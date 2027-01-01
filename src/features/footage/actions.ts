"use server"

import { revalidatePath } from "next/cache"
import { unstable_rethrow } from "next/navigation"
import { z } from "zod"

import { getBrandKit } from "@/features/brand-kits"
import { getSubtitleProvider, getWorkspaceAiKey } from "@/features/ai-keys"
import { requireWorkspaceAccess } from "@/features/workspaces"
import { aiLimits, userLimits } from "@/shared/config/limits"
import { enqueue } from "@/shared/jobs"
import { AppError } from "@/shared/lib/errors"
import { logValue } from "@/shared/lib/log-value"
import { err, ok, toResultError, type Result } from "@/shared/lib/result"
import { consumeRateLimit } from "@/shared/rate-limit"
import {
  completeMultipartUpload,
  deleteFolder,
  fileSize,
  startMultipartUpload,
  type MultipartUpload,
} from "@/shared/storage"

import {
  analyzeFootageJob,
  processFootageJob,
  transcribeFootageJob,
} from "./jobs/definitions"
import { aimAt } from "./lib/aim"
import { parseStoredAnalysis } from "./lib/analysis"
import { directEdit, type EditPlan } from "./lib/direct-edit"
import { parseStoredRecording } from "./lib/recording"
import { parseStoredInsight } from "./lib/insight"
import { suggestGraphic, type GraphicSuggestion } from "./lib/suggest-graphic"
import { clipMediaUrls, getFootage } from "./queries"
import {
  addMarkerSchema,
  completeUploadSchema,
  directEditSchema,
  footageIdSchema,
  moveMarkerSchema,
  requestUploadSchema,
  suggestGraphicSchema,
  updateMarkerSchema,
  updatePresentationSchema,
  updateShotSchema,
} from "./schema"
import * as service from "./service"

// Same pattern as brand-kits/actions.ts: validate → authorize → service →
// revalidate, returning a Result; only Next's redirects are rethrown.

function invalid(error: z.ZodError, message: string) {
  const fieldErrors: Record<string, string[]> = {}
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".") || "form"
    ;(fieldErrors[key] ??= []).push(issue.message)
  }
  // Show the specific reason (e.g. the wrong file type) when there's one.
  return new AppError("VALIDATION", error.issues[0]?.message ?? message, {
    fieldErrors,
  })
}

function refreshFootage(kitId?: string) {
  revalidatePath(
    kitId ? `/brand-kits/${kitId}/footage` : "/brand-kits",
    "layout"
  )
}

export type FootageUpload = {
  footageId: string
  /** Signed PUTs to storage, one per slice of the file (see uploadToStorage). */
  upload: MultipartUpload
  /** The same for the webcam's file, when the recording has one. */
  cameraUpload: MultipartUpload | null
}

/**
 * Step 1 of an upload: checks the plan's limits, creates the clip and opens
 * a multipart upload straight to storage, each part signed at its exact
 * length so the file can't exceed the declared size.
 */
export async function requestFootageUpload(
  input: unknown
): Promise<Result<FootageUpload>> {
  try {
    const parsed = requestUploadSchema.safeParse(input)
    if (!parsed.success) throw invalid(parsed.error, "Check the file.")

    const { user, workspace } = await requireWorkspaceAccess("footage:upload")
    await consumeRateLimit({
      key: `clip-uploads:${user.id}`,
      limit: userLimits.clipUploadsPerDay,
      windowSeconds: 24 * 60 * 60,
      message: `You’ve added ${userLimits.clipUploadsPerDay} clips today. Try again tomorrow.`,
    })
    const { footageId, originalKey, cameraOriginalKey } =
      await service.createFootageUpload(workspace.id, parsed.data)
    // Two hours: a 1 GB clip on a slow 2 Mbit/s uplink still makes it, and
    // it's done well before the stale-upload sweep (3 hours) gives up on it.
    const expiresInSeconds = 2 * 60 * 60
    const upload = await startMultipartUpload(originalKey, {
      sizeBytes: parsed.data.sizeBytes,
      contentType: parsed.data.contentType,
      expiresInSeconds,
    })
    const { camera } = parsed.data
    const cameraUpload =
      camera && cameraOriginalKey
        ? await startMultipartUpload(cameraOriginalKey, {
            ...camera,
            expiresInSeconds,
          })
        : null

    refreshFootage(parsed.data.kitId)
    return ok({ footageId, upload, cameraUpload })
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

/**
 * Step 2: the browser says every part is sent. Joins them into the file,
 * checks it arrived at the declared size, then queues processing.
 */
export async function completeFootageUpload(
  input: unknown
): Promise<Result<null>> {
  try {
    const parsed = completeUploadSchema.safeParse(input)
    if (!parsed.success) throw invalid(parsed.error, "Check the upload.")
    const { footageId, uploadId, cameraUploadId, recordedMarksMs, recording } =
      parsed.data

    const { workspace } = await requireWorkspaceAccess("footage:upload")
    const clip = await service.getUploadingFootage(workspace.id, footageId)
    if (clip) {
      // Missing or wrong-sized parts are dropped and leave no file. A repeat
      // call finds the upload already joined: the size check decides.
      await completeMultipartUpload(clip.originalKey, uploadId, clip.sizeBytes)
      const size = await fileSize(clip.originalKey)
      if (size !== clip.sizeBytes) {
        const message = "The upload didn’t finish. Upload the clip again."
        await service.failFootage(footageId, message)
        throw new AppError("VALIDATION", message)
      }
    }
    const hasCamera = clip
      ? await joinCameraUpload(clip, cameraUploadId)
      : undefined
    // A repeated call (clip already processing) is fine: nothing to do.
    const started = await service.startProcessing(
      workspace.id,
      footageId,
      recordedMarksMs,
      recording,
      { hasCamera }
    )
    if (started) {
      await enqueue(
        processFootageJob,
        { footageId },
        { singletonKey: footageId }
      )
    }

    refreshFootage()
    return ok(null)
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

/**
 * Joins the webcam's upload. False if it didn't arrive whole: the
 * recording is worth keeping without it.
 */
async function joinCameraUpload(
  clip: NonNullable<Awaited<ReturnType<typeof service.getUploadingFootage>>>,
  uploadId: string | undefined
) {
  const { cameraOriginalKey: key, cameraSizeBytes: sizeBytes } = clip
  if (!key || !sizeBytes || !uploadId) return false
  try {
    await completeMultipartUpload(key, uploadId, sizeBytes)
    return (await fileSize(key)) === sizeBytes
  } catch (error) {
    console.warn(
      "[footage] webcam upload of %s not joined",
      logValue(clip.id),
      error
    )
    return false
  }
}

export async function deleteFootage(footageId: unknown): Promise<Result<null>> {
  try {
    const parsed = footageIdSchema.safeParse(footageId)
    if (!parsed.success) throw new AppError("NOT_FOUND", "Clip not found.")

    const { workspace } = await requireWorkspaceAccess("footage:delete")
    const { folder } = await service.deleteFootage(workspace.id, parsed.data)
    // The clip is gone either way; leftover files are only wasted space.
    await deleteFolder(folder).catch((error: unknown) =>
      console.warn("Couldn't delete footage files", folder, error)
    )

    refreshFootage()
    return ok(null)
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

export async function addFootageMarker(
  input: unknown
): Promise<Result<{ markerId: string }>> {
  try {
    const parsed = addMarkerSchema.safeParse(input)
    if (!parsed.success) throw invalid(parsed.error, "Check the marker.")

    const { workspace } = await requireWorkspaceAccess("footage:edit")
    const { id } = await service.addMarker(workspace.id, parsed.data)
    await queueAnalysis(workspace.id, parsed.data.footageId)

    refreshFootage()
    return ok({ markerId: id })
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

export async function updateFootageMarker(
  input: unknown
): Promise<Result<null>> {
  try {
    const parsed = updateMarkerSchema.safeParse(input)
    if (!parsed.success) throw invalid(parsed.error, "Check the label.")

    const { workspace } = await requireWorkspaceAccess("footage:edit")
    await service.updateMarkerLabel(
      workspace.id,
      parsed.data.markerId,
      parsed.data.label
    )

    refreshFootage()
    return ok(null)
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

export async function deleteFootageMarker(
  markerId: unknown
): Promise<Result<null>> {
  try {
    const parsed = footageIdSchema.safeParse(markerId)
    if (!parsed.success) throw new AppError("NOT_FOUND", "That marker is gone.")

    const { workspace } = await requireWorkspaceAccess("footage:edit")
    await service.deleteMarker(workspace.id, parsed.data)

    refreshFootage()
    return ok(null)
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

export async function updateMarkerShot(input: unknown): Promise<Result<null>> {
  try {
    const parsed = updateShotSchema.safeParse(input)
    if (!parsed.success)
      throw invalid(parsed.error, "Check the camera settings.")

    const { workspace } = await requireWorkspaceAccess("footage:edit")
    await service.setMarkerShot(
      workspace.id,
      parsed.data.markerId,
      parsed.data.shot
    )

    // No page refresh: the editor already shows this, and nothing else
    // renders shots or style (refreshing mid-playback was wasted work).
    return ok(null)
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

export async function updateFootagePresentation(
  input: unknown
): Promise<Result<{ version: number }>> {
  try {
    const parsed = updatePresentationSchema.safeParse(input)
    if (!parsed.success) throw invalid(parsed.error, "Check the clip’s style.")

    const { workspace } = await requireWorkspaceAccess("footage:edit")
    const version = await service.setFootagePresentation(
      workspace.id,
      parsed.data.footageId,
      parsed.data.presentation,
      parsed.data.baseVersion
    )

    // No page refresh: the editor already shows this, and nothing else
    // renders shots or style (refreshing mid-playback was wasted work).
    return ok({ version })
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

/**
 * "Direct with AI" (v2): plans the whole edit (camera look, cuts, text,
 * graphics, end card, lens) from the analysis, the brand kit and the
 * owner's words. Returns the plan; the editor applies it with the
 * deterministic engines as one undoable change, and saves as usual.
 */
export async function directFootageEdit(
  input: unknown
): Promise<Result<EditPlan>> {
  try {
    const parsed = directEditSchema.safeParse(input)
    if (!parsed.success)
      throw invalid(parsed.error, "Describe the ad you want.")

    const { workspace } = await requireWorkspaceAccess("footage:edit", "ai:use")
    const clip = await getFootage(workspace.id, parsed.data.footageId)
    if (!clip || clip.status !== "READY" || !clip.durationMs) {
      throw new AppError("NOT_FOUND", "That clip isn’t ready yet.")
    }
    if (clip.markers.length === 0) {
      throw new AppError(
        "VALIDATION",
        "Add a key moment first: the AI builds the edit around them."
      )
    }
    await consumeRateLimit({
      key: `motion-direction:${workspace.id}`,
      limit: aiLimits.motionDirectionsPerDay,
      windowSeconds: 24 * 60 * 60,
      message: `You’ve used AI direction ${aiLimits.motionDirectionsPerDay} times today. Adjust the edit by hand, or try again tomorrow.`,
    })

    const kit = await getBrandKit(workspace.id, clip.brandKitId)
    const analysis = parseStoredAnalysis(clip.analysis)
    const recording = parseStoredRecording(clip.recording)
    const plan = await directEdit({
      aiKey: await getWorkspaceAiKey(workspace.id),
      instruction: parsed.data.instruction,
      durationMs: clip.durationMs,
      moments: clip.markers.map((marker) => {
        const insight = parseStoredInsight(marker.insight)
        const aim = aimAt({ analysis, recording, insight, atMs: marker.atMs })
        return {
          id: marker.id,
          atMs: marker.atMs,
          label: marker.label,
          insight,
          aimZoom: aim?.zoom ?? null,
        }
      }),
      stillMs: (analysis?.idle ?? []).reduce(
        (sum, r) => sum + r.endMs - r.startMs,
        0
      ),
      brand: {
        name: kit?.name ?? "the product",
        description: kit?.description ?? "",
        audience: kit?.audience ?? "",
        tone: kit?.tone ?? null,
        bannedWords: kit?.bannedWords ?? [],
      },
    })
    return ok(plan)
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

export async function moveFootageMarker(input: unknown): Promise<Result<null>> {
  try {
    const parsed = moveMarkerSchema.safeParse(input)
    if (!parsed.success) throw invalid(parsed.error, "Check the new time.")

    const { workspace } = await requireWorkspaceAccess("footage:edit")
    const moved = await service.moveMarker(
      workspace.id,
      parsed.data.markerId,
      parsed.data.atMs
    )
    if (moved.needsInsight) await queueAnalysis(workspace.id, moved.footageId)

    refreshFootage()
    return ok(null)
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

/**
 * Queues the smart analysis (§7.4b), which also describes moments that
 * have no description yet. A failed enqueue is logged, not shown: the
 * stuck-analysis sweep queues it again.
 */
async function queueAnalysis(
  workspaceId: string,
  footageId: string,
  options = { redescribe: false }
) {
  if (!(await service.requestAnalysis(workspaceId, footageId, options))) {
    return false
  }
  await enqueueAnalysis(footageId)
  return true
}

const enqueueAnalysis = (footageId: string) =>
  enqueue(analyzeFootageJob, { footageId }, { singletonKey: footageId }).catch(
    (error: unknown) =>
      console.warn(
        "[footage] couldn't queue analysis for %s",
        logValue(footageId),
        error
      )
  )

/** "Analyse again": fresh activity map, colours and moment descriptions. */
export async function analyzeFootageAgain(
  footageId: unknown
): Promise<Result<null>> {
  try {
    const parsed = footageIdSchema.safeParse(footageId)
    if (!parsed.success) throw new AppError("NOT_FOUND", "That clip is gone.")

    const { workspace } = await requireWorkspaceAccess("footage:edit", "ai:use")
    const queued = await queueAnalysis(workspace.id, parsed.data, {
      redescribe: true,
    })
    if (!queued) throw new AppError("NOT_FOUND", "That clip isn’t ready yet.")

    refreshFootage()
    return ok(null)
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

/** Finds the zooms of a clip made before we looked for them, and uses them. */
export async function findFootageZooms(
  footageId: unknown
): Promise<Result<null>> {
  try {
    const parsed = footageIdSchema.safeParse(footageId)
    if (!parsed.success) throw new AppError("NOT_FOUND", "That clip is gone.")

    const { workspace } = await requireWorkspaceAccess("footage:edit")
    if (!(await service.requestZooms(workspace.id, parsed.data))) {
      throw new AppError("NOT_FOUND", "That clip isn’t ready yet.")
    }
    await enqueueAnalysis(parsed.data)

    refreshFootage()
    return ok(null)
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

/**
 * "Generate subtitles": has the worker write down what's said in the clip,
 * with the workspace's own key. Nothing is sent before someone asks.
 */
export async function generateSubtitles(
  footageId: unknown
): Promise<Result<null>> {
  try {
    const parsed = footageIdSchema.safeParse(footageId)
    if (!parsed.success) throw new AppError("NOT_FOUND", "That clip is gone.")

    const { workspace } = await requireWorkspaceAccess("footage:edit", "ai:use")
    if (!(await getSubtitleProvider(workspace.id))) {
      throw new AppError(
        "NO_API_KEY",
        "None of this workspace’s keys can transcribe audio. The owner can add one in Settings → AI keys."
      )
    }
    await consumeRateLimit({
      key: `transcripts:${workspace.id}`,
      limit: aiLimits.transcriptsPerDay,
      windowSeconds: 24 * 60 * 60,
      message: `You’ve made subtitles for ${aiLimits.transcriptsPerDay} clips today. Try again tomorrow.`,
    })
    const asked = await service.requestTranscript(workspace.id, parsed.data)
    if (asked === "missing") {
      throw new AppError("NOT_FOUND", "That clip isn’t ready yet.")
    }
    if (asked === "asked") {
      try {
        await enqueue(
          transcribeFootageJob,
          { footageId: parsed.data },
          { singletonKey: parsed.data }
        )
      } catch (error) {
        await service.failTranscript(
          parsed.data,
          "We couldn’t start. Try again in a moment."
        )
        throw error
      }
    }

    refreshFootage()
    return ok(null)
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

/** "Let AI choose": the graphic that suits a moment, and its label. */
export async function suggestMomentGraphic(
  input: unknown
): Promise<Result<GraphicSuggestion>> {
  try {
    const parsed = suggestGraphicSchema.safeParse(input)
    if (!parsed.success) throw new AppError("NOT_FOUND", "That moment is gone.")

    const { workspace } = await requireWorkspaceAccess("footage:edit", "ai:use")
    const clip = await getFootage(workspace.id, parsed.data.footageId)
    const marker = clip?.markers.find((m) => m.id === parsed.data.markerId)
    if (!clip || !marker)
      throw new AppError("NOT_FOUND", "That moment is gone.")
    await consumeRateLimit({
      key: `graphic-suggestion:${workspace.id}`,
      limit: aiLimits.graphicSuggestionsPerDay,
      windowSeconds: 24 * 60 * 60,
      message: `You’ve asked the AI for ${aiLimits.graphicSuggestionsPerDay} graphics today. Pick one of the suggestions, or try again tomorrow.`,
    })
    const kit = await getBrandKit(workspace.id, clip.brandKitId)
    return ok(
      await suggestGraphic({
        insight: parseStoredInsight(marker.insight),
        label: marker.label,
        brandName: kit?.name ?? "the product",
        aiKey: await getWorkspaceAiKey(workspace.id),
      })
    )
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

/**
 * Fresh signed links for a clip's video, poster and thumbnails (they're
 * signed for an hour). The editor asks before they expire, and when a
 * video fails to load, so long sessions never stall on a dead link.
 */
export async function freshFootageLinks(footageId: unknown): Promise<
  Result<{
    videoUrl: string | null
    posterUrl: string | null
    thumbnailsUrl: string | null
    cameraUrl: string | null
  }>
> {
  try {
    const parsed = footageIdSchema.safeParse(footageId)
    if (!parsed.success) throw new AppError("NOT_FOUND", "That clip is gone.")
    const { workspace } = await requireWorkspaceAccess("workspace:view")
    const clip = await getFootage(workspace.id, parsed.data)
    if (!clip) throw new AppError("NOT_FOUND", "That clip is gone.")
    return ok(await clipMediaUrls(clip))
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}
