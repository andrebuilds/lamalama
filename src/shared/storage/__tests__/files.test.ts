import { randomUUID } from "node:crypto"

import { beforeAll, describe, expect, it } from "vitest"

// Talks to a real bucket: the linked Neon branch locally (NEON_BRANCH is
// written by `neon env pull`), or CI's local S3 server (STORAGE_TESTS).
const hasStorage = Boolean(process.env.NEON_BRANCH || process.env.STORAGE_TESTS)

describe.runIf(hasStorage)("file storage (Neon)", () => {
  let storage: typeof import("../index")

  beforeAll(async () => {
    storage = await import("../index")
  })

  it("stores, signs, serves and deletes a file", async () => {
    const key = storage.workspaceFileKey(
      "test",
      "storage-check",
      `${randomUUID()}.txt`
    )
    await storage.putFile(key, new TextEncoder().encode("hello"), "text/plain")

    const url = await storage.signedFileUrl(key, 60)
    const response = await fetch(url)
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("text/plain")
    expect(await response.text()).toBe("hello")

    await storage.deleteFile(key)
    expect((await fetch(await storage.signedFileUrl(key, 60))).status).toBe(404)
  })

  it("never serves a file without a signature", async () => {
    const key = storage.workspaceFileKey(
      "test",
      "storage-check",
      `${randomUUID()}.txt`
    )
    await storage.putFile(
      key,
      new TextEncoder().encode("private"),
      "text/plain"
    )
    try {
      const signed = new URL(await storage.signedFileUrl(key, 60))
      const unsigned = `${signed.origin}${signed.pathname}`
      expect((await fetch(unsigned)).ok).toBe(false)
    } finally {
      await storage.deleteFile(key)
    }
  })

  it("treats deleting a missing file as done", async () => {
    await expect(
      storage.deleteFile(storage.workspaceFileKey("test", "missing.txt"))
    ).resolves.toBeUndefined()
  })

  const put = (url: string, size: number) =>
    fetch(url, { method: "PUT", body: new Uint8Array(size) })

  it("takes a browser upload in parts, each capped at its signed length", async () => {
    const folder = `workspaces/test/storage-check/${randomUUID()}/`
    const key = `${folder}clip.mp4`
    const sizeBytes = storage.UPLOAD_PART_BYTES + 16
    try {
      const upload = await storage.startMultipartUpload(key, {
        sizeBytes,
        contentType: "video/mp4",
        expiresInSeconds: 60,
      })
      expect(upload.parts.map((part) => part.number)).toEqual([1, 2])
      const [first, last] = upload.parts

      expect((await put(last.url, 17)).ok).toBe(false)
      expect((await put(first.url, storage.UPLOAD_PART_BYTES)).ok).toBe(true)
      expect((await put(last.url, 16)).ok).toBe(true)

      expect(
        await storage.completeMultipartUpload(key, upload.uploadId, sizeBytes)
      ).toBe(true)
      expect(await storage.fileSize(key)).toBe(sizeBytes)
    } finally {
      await storage.deleteFolder(folder)
    }
    expect(await storage.fileSize(key)).toBeNull()
  })

  it("won't join an upload with a part missing", async () => {
    const folder = `workspaces/test/storage-check/${randomUUID()}/`
    const key = `${folder}clip.mp4`
    const sizeBytes = storage.UPLOAD_PART_BYTES + 16
    try {
      const upload = await storage.startMultipartUpload(key, {
        sizeBytes,
        contentType: "video/mp4",
        expiresInSeconds: 60,
      })
      await put(upload.parts[0].url, storage.UPLOAD_PART_BYTES)

      expect(
        await storage.completeMultipartUpload(key, upload.uploadId, sizeBytes)
      ).toBe(false)
      expect(await storage.fileSize(key)).toBeNull()
    } finally {
      await storage.deleteFolder(folder)
    }
  })

  it("drops unfinished uploads with their folder", async () => {
    const folder = `workspaces/test/storage-check/${randomUUID()}/`
    const upload = await storage.startMultipartUpload(`${folder}clip.mp4`, {
      sizeBytes: 16,
      contentType: "video/mp4",
      expiresInSeconds: 60,
    })
    expect((await put(upload.parts[0].url, 16)).ok).toBe(true)

    await storage.deleteFolder(folder)
    expect(await storage.abortUnfinishedUploads(folder)).toBe(0)
  })

  it("streams files between storage and disk", async () => {
    const { mkdtemp, readFile, rm, writeFile } =
      await import("node:fs/promises")
    const { tmpdir } = await import("node:os")
    const { join } = await import("node:path")
    const dir = await mkdtemp(join(tmpdir(), "lamalama-storage-"))
    const folder = `workspaces/test/storage-check/${randomUUID()}/`
    try {
      const source = join(dir, "in.bin")
      const bytes = new Uint8Array(3 * 1024 * 1024).map((_, i) => i % 251)
      await writeFile(source, bytes)

      await storage.uploadFromFile(
        `${folder}file.bin`,
        source,
        "application/octet-stream"
      )
      const copy = join(dir, "out.bin")
      await storage.downloadToFile(`${folder}file.bin`, copy)

      expect(Buffer.compare(await readFile(copy), Buffer.from(bytes))).toBe(0)
    } finally {
      await storage.deleteFolder(folder)
      await rm(dir, { recursive: true, force: true })
    }
  })
})
