"use client"

import {
  completeFootageUpload,
  deleteFootage,
  requestFootageUpload,
} from "../actions"
import type { RecordingInfo } from "./recording"
import { uploadToStorage } from "./upload-to-storage"

/**
 * The whole upload, for files and recordings: open a multipart upload, send
 * the file to storage in parts, then confirm so the server joins them and
 * the worker starts. If sending fails, the half-made clip (and any parts
 * already sent) is removed. Returns the new clip's id, or an error message.
 * The webcam's file goes after the recording; if it can't be sent, the
 * recording is kept without it.
 */
export async function sendFootage(input: {
  kitId: string
  file: Blob
  /** The file's video type (see videoTypeOf); signed into the upload. */
  contentType: string
  /** The webcam's own file, when a recording has one. */
  camera?: { file: Blob; contentType: string } | null
  name: string
  source: "UPLOAD" | "RECORDING"
  recordedMarksMs?: number[]
  /** What the recorder saw besides the video (recordings only). */
  recording?: RecordingInfo
  onProgress: (fraction: number) => void
  signal?: AbortSignal
}): Promise<{ footageId: string; cameraLost: boolean } | { error: string }> {
  const requested = await requestFootageUpload({
    kitId: input.kitId,
    name: input.name,
    sizeBytes: input.file.size,
    contentType: input.contentType,
    source: input.source,
    camera: input.camera
      ? {
          sizeBytes: input.camera.file.size,
          contentType: input.camera.contentType,
        }
      : undefined,
  })
  if (!requested.ok) return { error: requested.error.message }
  const { footageId, upload, cameraUpload } = requested.data
  const total = input.file.size + (input.camera?.file.size ?? 0)
  const share = input.file.size / total
  let cameraSent = false

  // Closing the tab mid-upload would lose it: ask first.
  const warn = (event: BeforeUnloadEvent) => event.preventDefault()
  window.addEventListener("beforeunload", warn)
  try {
    await uploadToStorage(upload, input.file, {
      onProgress: (fraction) => input.onProgress(fraction * share),
      signal: input.signal,
    })
    if (input.camera && cameraUpload) {
      try {
        await uploadToStorage(cameraUpload, input.camera.file, {
          onProgress: (fraction) =>
            input.onProgress(share + fraction * (1 - share)),
          signal: input.signal,
        })
        cameraSent = true
      } catch (error) {
        if (input.signal?.aborted) throw error
      }
    }
  } catch (error) {
    await deleteFootage(footageId)
    if (error instanceof DOMException && error.name === "AbortError") {
      return { error: "Upload cancelled." }
    }
    return {
      error: "The upload was interrupted. Check your connection and try again.",
    }
  } finally {
    window.removeEventListener("beforeunload", warn)
  }

  const completed = await completeFootageUpload({
    footageId,
    uploadId: upload.uploadId,
    cameraUploadId: cameraSent ? cameraUpload?.uploadId : undefined,
    recordedMarksMs: input.recordedMarksMs ?? [],
    recording: input.recording,
  })
  return completed.ok
    ? { footageId, cameraLost: Boolean(input.camera) && !cameraSent }
    : { error: completed.error.message }
}
