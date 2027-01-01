import { randomUUID } from "node:crypto"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { AppError } from "@/shared/lib/errors"
import { lineText, parseTranscript } from "@/shared/motion"

// Real database, ffmpeg and storage; the transcription service is a mock.
const hasStorage = Boolean(process.env.NEON_BRANCH || process.env.STORAGE_TESTS)

describe.runIf(hasStorage)("transcribeFootage job", { timeout: 60_000 }, () => {
  let db: typeof import("@/shared/db").db
  let service: typeof import("../service")
  let storage: typeof import("@/shared/storage")
  let media: typeof import("@/shared/media")
  let encryptSecret: typeof import("@/shared/lib/secrets").encryptSecret
  let transcribeFootage: typeof import("../jobs/transcribe-footage").transcribeFootage
  let dir: string
  const workspaceIds: string[] = []
  const files: string[] = []

  beforeAll(async () => {
    ;({ db } = await import("@/shared/db"))
    service = await import("../service")
    storage = await import("@/shared/storage")
    media = await import("@/shared/media")
    ;({ encryptSecret } = await import("@/shared/lib/secrets"))
    ;({ transcribeFootage } = await import("../jobs/transcribe-footage"))
    dir = await mkdtemp(join(tmpdir(), "lamalama-subtitles-test-"))
  })

  afterEach(async () => {
    for (const key of files.splice(0)) {
      await storage.deleteFolder(key.slice(0, key.lastIndexOf("/") + 1))
    }
    await db.workspace.deleteMany({
      where: { id: { in: workspaceIds.splice(0) } },
    })
  })
  afterAll(() => rm(dir, { recursive: true, force: true }))

  /**
   * A 9-second clip with a tone ("speech") at 1–3s and 5–8s, or the sound
   * given, its transcript asked for, in a workspace with these keys.
   */
  async function askedClip(
    providers: string[],
    sound:
      | string
      | null = "aevalsrc='0.4*sin(2*PI*300*t)*(between(t,1,3)+between(t,5,8))':d=9:s=48000"
  ) {
    const workspace = await db.workspace.create({
      data: {
        name: "T",
        secrets: {
          create: providers.map((provider) => ({
            provider,
            encrypted: encryptSecret(`key-of-${provider}`),
            hint: "1111",
          })),
        },
      },
    })
    workspaceIds.push(workspace.id)
    const kit = await db.brandKit.create({
      data: { workspaceId: workspace.id, name: "A", url: "https://a.app/" },
    })
    const video = join(dir, `${randomUUID()}.mp4`)
    await media.runFfmpeg(
      [
        ...[
          "-f",
          "lavfi",
          "-i",
          "color=c=gray:duration=9:size=320x180:rate=30",
        ],
        ...(sound ? ["-f", "lavfi", "-i", sound, "-c:a", "aac"] : []),
        ...["-c:v", "libx264", "-pix_fmt", "yuv420p", "-t", "9", video],
      ],
      { timeoutMs: 60_000 }
    )
    const videoKey = `workspaces/${workspace.id}/test/${randomUUID()}/video.mp4`
    await storage.uploadFromFile(videoKey, video, "video/mp4")
    files.push(videoKey)
    const clip = await db.footage.create({
      data: {
        workspaceId: workspace.id,
        brandKitId: kit.id,
        name: "Demo",
        source: "UPLOAD",
        status: "READY",
        originalKey: "x",
        contentType: "video/mp4",
        sizeBytes: 1,
        videoKey,
        durationMs: 9000,
        width: 320,
        height: 180,
      },
      select: { id: true },
    })
    const footageId = clip.id
    expect(await service.requestTranscript(workspace.id, footageId)).toBe(
      "asked"
    )
    return { footageId, workspaceId: workspace.id }
  }

  const run = (
    footageId: string,
    transcribe: NonNullable<
      Parameters<typeof transcribeFootage>[1]["transcribe"]
    >,
    isLastAttempt = false
  ) =>
    transcribeFootage(
      { footageId },
      { signal: new AbortController().signal, isLastAttempt, transcribe }
    )
  const stored = (id: string) => db.footage.findUniqueOrThrow({ where: { id } })

  it("saves each word at its time in the clip", async () => {
    const { footageId } = await askedClip(["google"])
    const transcribe = vi.fn().mockResolvedValue({
      text: "Hello world.",
      words: [
        { text: "Hello", startMs: 200, endMs: 700 },
        { text: "world.", startMs: 4300, endMs: 99_999 },
      ],
    })
    await run(footageId, transcribe)

    // Only the speech is sent, in one piece (it's short).
    expect(transcribe).toHaveBeenCalledTimes(1)
    const [wav, { aiKey }] = transcribe.mock.calls[0]!
    expect(aiKey).toEqual({ provider: "google", key: "key-of-google" })
    const seconds = (wav.length - 44) / 32_000
    expect(seconds).toBeGreaterThan(7)
    expect(seconds).toBeLessThan(7.7)

    const clip = await stored(footageId)
    expect(clip.transcriptStatus).toBe("READY")
    const transcript = parseTranscript(clip.transcript)!
    expect(transcript).toMatchObject({ provider: "google", estimated: false })
    const words = transcript.lines.flatMap((line) => line.words)
    // The piece starts 200ms before the speech, at about 0.8s.
    expect(Math.abs(words[0]!.startMs - 1000)).toBeLessThan(60)
    expect(words[1]!.endMs).toBeLessThanOrEqual(9000)
  })

  it("works out the times when the service gives none", async () => {
    const { footageId } = await askedClip(["anthropic", "openai"])
    const transcribe = vi
      .fn()
      .mockResolvedValue({ text: "One two. Three four five.", words: null })
    await run(footageId, transcribe)
    // Anthropic can't transcribe: the other key does.
    expect(transcribe.mock.calls[0]![1].aiKey.provider).toBe("openai")
    const transcript = parseTranscript((await stored(footageId)).transcript)!
    expect(transcript.estimated).toBe(true)
    expect(transcript.lines.map(lineText)).toEqual([
      "One two.",
      "Three four five.",
    ])
    expect(
      Math.abs(transcript.lines[1]!.words[0]!.startMs - 5000)
    ).toBeLessThan(60)
  })

  it("says why when there's nothing to transcribe, without a paid call", async () => {
    const transcribe = vi.fn()
    const mute = await askedClip(["google"], null)
    await run(mute.footageId, transcribe)
    expect(await stored(mute.footageId)).toMatchObject({
      transcriptStatus: "FAILED",
      transcriptError: expect.stringMatching(/no sound/),
    })
    const silent = await askedClip(["google"], "anullsrc=r=48000:cl=mono:d=9")
    await run(silent.footageId, transcribe)
    expect((await stored(silent.footageId)).transcriptError).toMatch(
      /couldn’t hear anyone/
    )
    const noKey = await askedClip(["anthropic"])
    await run(noKey.footageId, transcribe)
    expect((await stored(noKey.footageId)).transcriptError).toMatch(/keys/)
    expect(transcribe).not.toHaveBeenCalled()
  })

  it("shows what the service refused, and keeps the subtitles there were", async () => {
    const { footageId, workspaceId } = await askedClip(["openrouter"])
    await run(footageId, async () => ({
      text: "Hi",
      words: [{ text: "Hi", startMs: 0, endMs: 300 }],
    }))
    const before = (await stored(footageId)).transcript
    expect(await service.requestTranscript(workspaceId, footageId)).toBe(
      "asked"
    )
    // Asking twice doesn't pay twice.
    expect(await service.requestTranscript(workspaceId, footageId)).toBe("busy")
    await run(footageId, async () => {
      throw new AppError("NO_API_KEY", "OpenRouter rejected this key.")
    })
    expect(await stored(footageId)).toMatchObject({
      transcript: before,
      transcriptStatus: "FAILED",
      transcriptError: "OpenRouter rejected this key.",
    })
    // A late copy of the job finds nothing to do.
    const late = vi.fn()
    await run(footageId, late)
    expect(late).not.toHaveBeenCalled()
  })

  it("is for the clip's workspace only", async () => {
    const { footageId } = await askedClip(["google"])
    const other = await db.workspace.create({ data: { name: "Other" } })
    workspaceIds.push(other.id)
    expect(await service.requestTranscript(other.id, footageId)).toBe("missing")
  })
})
