import "server-only"

import sharp from "sharp"

import { AppError } from "./errors"

/** Largest input we decode: stops "decompression bombs" (tiny file, huge image). */
const MAX_INPUT_PIXELS = 4096 * 4096

/**
 * Re-encodes an uploaded image (already sniffed as PNG, JPEG or WebP) to
 * WebP, at most `maxSide` pixels on its longest side. Re-encoding drops
 * every metadata block (EXIF with GPS position, camera, comments) and any
 * bytes hidden after the image; transparency is kept. Throws when the file
 * isn't a decodable image or is larger than 4096×4096 pixels.
 */
export async function normalizeImage(
  bytes: Uint8Array,
  { maxSide }: { maxSide: number }
): Promise<{ bytes: Uint8Array; type: "image/webp" }> {
  const output = await sharp(bytes, {
    limitInputPixels: MAX_INPUT_PIXELS,
    failOn: "error",
  })
    // Applies the EXIF orientation before the metadata goes away.
    .rotate()
    .resize({
      width: maxSide,
      height: maxSide,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 90, alphaQuality: 100 })
    .toBuffer()
  return { bytes: new Uint8Array(output), type: "image/webp" }
}

/**
 * normalizeImage for a user's upload: a file sharp can't read becomes a
 * message the user can act on instead of an internal error.
 */
export async function normalizeUpload(
  bytes: Uint8Array,
  options: { maxSide: number }
) {
  try {
    return await normalizeImage(bytes, options)
  } catch {
    throw new AppError(
      "VALIDATION",
      "We couldn’t read that image. Export it again as a PNG, JPEG or WebP, at most 4096 × 4096 pixels."
    )
  }
}
