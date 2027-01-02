import { randomUUID } from "node:crypto"

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

// Replaced: the signed-in user, Next's cache, the job queue and storage.
// Validation, permissions, limits and database writes are real.
const requireUser = vi.fn()
vi.mock("@/features/auth", () => ({ requireUser }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

const enqueue = vi.fn()
vi.mock("@/shared/jobs", () => ({ enqueue }))

const startMultipartUpload = vi.fn()
const completeMultipartUpload = vi.fn()
const fileSize = vi.fn()
const deleteFolder = vi.fn()
vi.mock("@/shared/storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/storage")>()),
  startMultipartUpload,
  completeMultipartUpload,
  fileSize,
  deleteFolder,
}))

const hasDatabase = Boolean(process.env.DATABASE_URL)

describe.runIf(hasDatabase)("footage actions", () => {
  const userId = `test-${randomUUID()}`
  let db: typeof import("@/shared/db").db
  let actions: typeof import("../actions")
  let workspaceId: string
  let kitId: string

  beforeAll(async () => {
    ;({ db } = await import("@/shared/db"))
    actions = await import("../actions")
    const user = await db.user.create({
      data: { id: userId, name: "Ada", email: `${userId}@example.com` },
    })
    requireUser.mockResolvedValue({ user })
    const { getCurrentWorkspace } = await import("@/features/workspaces")
    ;({
      workspace: { id: workspaceId },
    } = await getCurrentWorkspace())
    ;({ id: kitId } = await db.brandKit.create({
      data: { workspaceId, name: "Acme", url: "https://acme.app/" },
    }))
  })

  beforeEach(() => {
    requireUser.mockResolvedValue({ user: { id: userId, name: "Ada" } })
    startMultipartUpload.mockResolvedValue({
      uploadId: "upload-1",
      partBytes: 16 * 1024 * 1024,
      parts: [{ number: 1, url: "https://storage.example/media/part-1" }],
    })
    completeMultipartUpload.mockResolvedValue(true)
    fileSize.mockResolvedValue(1_000)
    deleteFolder.mockResolvedValue(undefined)
    enqueue.mockResolvedValue("job-1")
  })

  afterEach(async () => {
    vi.clearAllMocks()
    await db.footage.deleteMany({ where: { brandKitId: kitId } })
    await db.membership.updateMany({
      where: { workspaceId },
      data: { role: "OWNER" },
    })
  })

  afterAll(async () => {
    await db.user.delete({ where: { id: userId } })
  })

  const request = (overrides: Record<string, unknown> = {}) =>
    actions.requestFootageUpload({
      kitId,
      name: "Demo.mp4",
      sizeBytes: 1_000,
      contentType: "video/mp4",
      source: "UPLOAD",
      ...overrides,
    })

  async function uploaded() {
    const result = await request()
    if (!result.ok) throw new Error(result.error.message)
    return result.data.footageId
  }

  const complete = (footageId: string, extra: Record<string, unknown> = {}) =>
    actions.completeFootageUpload({ footageId, uploadId: "upload-1", ...extra })

  it("opens an upload capped at the declared size", async () => {
    const result = await request()

    expect(result).toMatchObject({
      ok: true,
      data: { upload: { uploadId: "upload-1" } },
    })
    const clip = await db.footage.findFirstOrThrow({
      where: { brandKitId: kitId },
    })
    expect(startMultipartUpload).toHaveBeenCalledWith(clip.originalKey, {
      sizeBytes: 1_000,
      contentType: "video/mp4",
      expiresInSeconds: 2 * 60 * 60,
    })
  })

  describe("with a webcam", () => {
    const camera = { sizeBytes: 500, contentType: "video/webm;codecs=vp9" }

    /** What storage holds once the uploads are joined. */
    const arrives = (cameraBytes: number) =>
      fileSize.mockImplementation(async (key: string) =>
        key.includes("camera") ? cameraBytes : 1_000
      )

    async function withCamera() {
      const result = await request({ source: "RECORDING", camera })
      if (!result.ok) throw new Error(result.error.message)
      return result.data
    }

    it("opens a second upload, next to the recording", async () => {
      const { footageId, cameraUpload } = await withCamera()
      expect(cameraUpload).toMatchObject({ uploadId: "upload-1" })
      const clip = await db.footage.findUniqueOrThrow({
        where: { id: footageId },
      })
      expect(clip.cameraOriginalKey).toBe(
        clip.originalKey.replace("original.mp4", "camera-original.webm")
      )
      expect(startMultipartUpload).toHaveBeenCalledWith(
        clip.cameraOriginalKey,
        expect.objectContaining({ sizeBytes: 500, contentType: "video/webm" })
      )
    })

    it("keeps it when both files arrive whole", async () => {
      const { footageId } = await withCamera()
      arrives(500)
      expect(
        await complete(footageId, { cameraUploadId: "camera-1" })
      ).toMatchObject({ ok: true })
      expect(
        await db.footage.findUniqueOrThrow({ where: { id: footageId } })
      ).toMatchObject({
        status: "PROCESSING",
        cameraOriginalKey: expect.stringContaining("camera-original"),
      })
    })

    it.each([
      ["never sent", {}, 500],
      ["cut short", { cameraUploadId: "camera-1" }, 499],
    ])("keeps the recording when it's %s", async (_why, extra, size) => {
      const { footageId } = await withCamera()
      arrives(size)
      expect(await complete(footageId, extra)).toMatchObject({ ok: true })
      expect(
        await db.footage.findUniqueOrThrow({ where: { id: footageId } })
      ).toMatchObject({ status: "PROCESSING", cameraOriginalKey: null })
    })
  })

  it("explains a wrong file type", async () => {
    expect(await request({ contentType: "image/gif" })).toMatchObject({
      ok: false,
      error: {
        code: "VALIDATION",
        message: "Upload an MP4, MOV or WebM video.",
      },
    })
    expect(startMultipartUpload).not.toHaveBeenCalled()
  })

  it("refuses viewers", async () => {
    await db.membership.updateMany({
      where: { workspaceId },
      data: { role: "VIEWER" },
    })

    expect(await request()).toMatchObject({
      ok: false,
      error: { code: "FORBIDDEN" },
    })
  })

  it("joins the parts and queues processing once the file has arrived", async () => {
    const footageId = await uploaded()

    const result = await complete(footageId, { recordedMarksMs: [1500] })

    expect(result).toEqual({ ok: true, data: null })
    const clip = await db.footage.findUniqueOrThrow({
      where: { id: footageId },
      include: { markers: true },
    })
    expect(completeMultipartUpload).toHaveBeenCalledWith(
      clip.originalKey,
      "upload-1",
      1_000
    )
    const { processFootageJob } = await import("../jobs/definitions")
    expect(enqueue).toHaveBeenCalledWith(
      processFootageJob,
      { footageId },
      { singletonKey: footageId }
    )
    expect(clip.status).toBe("PROCESSING")
    expect(clip.markers).toMatchObject([{ atMs: 1500, source: "MANUAL" }])
  })

  it("doesn't queue twice when the browser repeats itself", async () => {
    const footageId = await uploaded()

    await complete(footageId)
    await complete(footageId)

    expect(enqueue).toHaveBeenCalledTimes(1)
  })

  it.each([
    ["missing", null],
    ["smaller than declared", 600],
    ["bigger than declared", 5_000],
  ])("fails the clip when the stored file is %s", async (_label, size) => {
    const footageId = await uploaded()
    completeMultipartUpload.mockResolvedValue(false)
    fileSize.mockResolvedValue(size)

    expect(await complete(footageId)).toMatchObject({
      ok: false,
      error: { message: "The upload didn’t finish. Upload the clip again." },
    })
    expect(enqueue).not.toHaveBeenCalled()
    expect(
      (await db.footage.findUniqueOrThrow({ where: { id: footageId } })).status
    ).toBe("FAILED")
  })

  it("deletes the clip and its files", async () => {
    const footageId = await uploaded()

    expect(await actions.deleteFootage(footageId)).toEqual({
      ok: true,
      data: null,
    })
    expect(deleteFolder).toHaveBeenCalledWith(
      `workspaces/${workspaceId}/brand-kits/${kitId}/footage/${footageId}/`
    )
    expect(await db.footage.count({ where: { id: footageId } })).toBe(0)
  })

  it("manages markers on a ready clip", async () => {
    const footageId = await uploaded()
    await db.footage.update({
      where: { id: footageId },
      data: { status: "READY", durationMs: 10_000 },
    })

    const added = await actions.addFootageMarker({
      footageId,
      atMs: 4200,
      label: "Reports",
    })
    expect(added).toMatchObject({ ok: true })
    if (!added.ok) return
    expect(
      await actions.updateFootageMarker({
        markerId: added.data.markerId,
        label: "Reports page",
      })
    ).toEqual({ ok: true, data: null })
    expect(await actions.deleteFootageMarker(added.data.markerId)).toEqual({
      ok: true,
      data: null,
    })
    expect(await db.footageMarker.count({ where: { footageId } })).toBe(0)
  })

  it("queues the smart analysis for a new moment, and on request", async () => {
    const footageId = await uploaded()
    await db.footage.update({
      where: { id: footageId },
      data: { status: "READY", durationMs: 10_000, analysisStatus: "READY" },
    })
    const analyzeCall = [
      expect.objectContaining({ name: "footage.analyze" }),
      { footageId },
      { singletonKey: footageId },
    ]

    // A new moment gets described.
    await actions.addFootageMarker({ footageId, atMs: 1000 })
    expect(enqueue).toHaveBeenCalledWith(...analyzeCall)
    expect(
      (await db.footage.findUniqueOrThrow({ where: { id: footageId } }))
        .analysisStatus
    ).toBe("PENDING")

    // "Analyse again" starts over.
    enqueue.mockClear()
    await db.footage.update({
      where: { id: footageId },
      data: { analysisStatus: "READY" },
    })
    expect(await actions.analyzeFootageAgain(footageId)).toEqual({
      ok: true,
      data: null,
    })
    expect(enqueue).toHaveBeenCalledWith(...analyzeCall)

    // A queue hiccup doesn't fail the edit (the sweep re-queues it).
    enqueue.mockRejectedValueOnce(new Error("queue down"))
    expect(
      await actions.addFootageMarker({ footageId, atMs: 2000 })
    ).toMatchObject({
      ok: true,
    })
  })

  it("looks for zooms in a clip made before they existed, for editors", async () => {
    const footageId = await uploaded()
    expect(await actions.findFootageZooms(footageId)).toMatchObject({
      ok: false,
      error: { code: "NOT_FOUND" },
    })
    await db.footage.update({
      where: { id: footageId },
      data: { status: "READY", analysisStatus: "READY" },
    })
    expect(await actions.findFootageZooms(footageId)).toEqual({
      ok: true,
      data: null,
    })
    expect(
      await db.footage.findUniqueOrThrow({ where: { id: footageId } })
    ).toMatchObject({
      analysisStatus: "PENDING",
      autoZooms: { on: true, pending: true, items: [] },
    })
    expect(enqueue).toHaveBeenCalledTimes(1)

    await db.membership.updateMany({
      where: { workspaceId },
      data: { role: "VIEWER" },
    })
    expect(await actions.findFootageZooms(footageId)).toMatchObject({
      ok: false,
      error: { code: "FORBIDDEN" },
    })
    expect(enqueue).toHaveBeenCalledTimes(1)
  })

  it("won't analyse a clip that isn't ready, or for viewers", async () => {
    const footageId = await uploaded()
    expect(await actions.analyzeFootageAgain(footageId)).toMatchObject({
      ok: false,
      error: { code: "NOT_FOUND" },
    })
    await db.membership.updateMany({
      where: { workspaceId },
      data: { role: "VIEWER" },
    })
    expect(await actions.analyzeFootageAgain(footageId)).toMatchObject({
      ok: false,
      error: { code: "FORBIDDEN" },
    })
    expect(enqueue).not.toHaveBeenCalled()
  })

  describe("generateSubtitles", () => {
    const giveKey = (provider: string) =>
      db.workspaceSecret.create({
        data: { workspaceId, provider, encrypted: "x", hint: "1111" },
      })
    async function readyClip() {
      const footageId = await uploaded()
      await db.footage.update({
        where: { id: footageId },
        data: { status: "READY", durationMs: 5000 },
      })
      enqueue.mockClear()
      return footageId
    }
    const status = async (id: string) =>
      (await db.footage.findUniqueOrThrow({ where: { id } })).transcriptStatus

    afterEach(() => db.workspaceSecret.deleteMany({ where: { workspaceId } }))

    it("asks the worker once, however many times it's pressed", async () => {
      const footageId = await readyClip()
      await giveKey("google")
      expect(await actions.generateSubtitles(footageId)).toMatchObject({
        ok: true,
      })
      expect(await actions.generateSubtitles(footageId)).toMatchObject({
        ok: true,
      })
      expect(enqueue).toHaveBeenCalledTimes(1)
      expect(enqueue.mock.calls[0]![0]).toMatchObject({
        name: "footage.transcribe",
      })
      expect(await status(footageId)).toBe("PENDING")
    })

    it("needs a key that can transcribe, and someone who can edit", async () => {
      const footageId = await readyClip()
      await giveKey("anthropic")
      expect(await actions.generateSubtitles(footageId)).toMatchObject({
        ok: false,
        error: { code: "NO_API_KEY" },
      })
      await giveKey("google")
      await db.membership.updateMany({
        where: { workspaceId },
        data: { role: "VIEWER" },
      })
      expect(await actions.generateSubtitles(footageId)).toMatchObject({
        ok: false,
        error: { code: "FORBIDDEN" },
      })
      expect(enqueue).not.toHaveBeenCalled()
      expect(await status(footageId)).toBeNull()
    })

    it("can be pressed again when the queue didn't take it", async () => {
      const footageId = await readyClip()
      await giveKey("google")
      enqueue.mockRejectedValueOnce(new Error("no queue"))
      expect(await actions.generateSubtitles(footageId)).toMatchObject({
        ok: false,
      })
      expect(await status(footageId)).toBe("FAILED")
      expect(await actions.generateSubtitles(footageId)).toMatchObject({
        ok: true,
      })
    })
  })
})
