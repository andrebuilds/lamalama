import sharp from "sharp"
import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const { normalizeImage } = await import("../normalize-image")

/** A small JPEG carrying EXIF metadata, like a phone photo. */
async function photoWithExif(width: number, height: number) {
  return new Uint8Array(
    await sharp({
      create: { width, height, channels: 3, background: "#7799aa" },
    })
      .jpeg()
      .withExif({ IFD0: { Make: "PhoneMaker", Artist: "Someone" } })
      .toBuffer()
  )
}

describe("normalizeImage", () => {
  it("re-encodes to WebP without any metadata", async () => {
    const input = await photoWithExif(300, 200)
    expect((await sharp(input).metadata()).exif).toBeDefined()

    const { bytes, type } = await normalizeImage(input, { maxSide: 512 })
    const meta = await sharp(bytes).metadata()
    expect(type).toBe("image/webp")
    expect(meta.format).toBe("webp")
    expect(meta.exif).toBeUndefined()
    expect(meta.icc).toBeUndefined()
    expect([meta.width, meta.height]).toEqual([300, 200])
  })

  it("shrinks large images to the longest side", async () => {
    const input = await photoWithExif(2000, 1000)
    const { bytes } = await normalizeImage(input, { maxSide: 512 })
    const meta = await sharp(bytes).metadata()
    expect([meta.width, meta.height]).toEqual([512, 256])
  })

  it("keeps transparency", async () => {
    const input = new Uint8Array(
      await sharp({
        create: {
          width: 64,
          height: 64,
          channels: 4,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        },
      })
        .png()
        .toBuffer()
    )
    const { bytes } = await normalizeImage(input, { maxSide: 512 })
    expect((await sharp(bytes).metadata()).hasAlpha).toBe(true)
  })

  it("refuses images over 4096×4096 pixels", async () => {
    const input = new Uint8Array(
      await sharp({
        create: { width: 5000, height: 5000, channels: 3, background: "#fff" },
      })
        .png({ compressionLevel: 9 })
        .toBuffer()
    )
    await expect(normalizeImage(input, { maxSide: 512 })).rejects.toThrow()
  })

  it("refuses bytes that only look like an image", async () => {
    const fake = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3,
    ])
    await expect(normalizeImage(fake, { maxSide: 512 })).rejects.toThrow()
  })
})
