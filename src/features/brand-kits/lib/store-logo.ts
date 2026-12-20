import "server-only"

import { randomUUID } from "node:crypto"

import { normalizeImage } from "@/shared/lib/normalize-image"
import { deleteFile, putFile, workspaceFileKey } from "@/shared/storage"

import { setBrandKitLogo } from "../service"

/** Removes a replaced file. A leftover file is harmless, so failures only log. */
export async function deleteOldLogo(key: string | null) {
  if (!key) return
  await deleteFile(key).catch((error: unknown) =>
    console.warn("Couldn't delete replaced logo", key, error)
  )
}

/**
 * Stores a sniffed logo (uploaded or fetched from the kit's website) under
 * a new key (each version gets its own key), points the kit at it, then
 * deletes the previous file. The image is re-encoded to WebP first: no
 * metadata or hidden bytes reach storage, and it is at most 1024 px.
 * Pass `normalize` to re-encode differently (uploads turn errors into a
 * message for the user).
 */
export async function storeLogo(
  workspaceId: string,
  kitId: string,
  source: Uint8Array,
  normalize: typeof normalizeImage = normalizeImage
) {
  const logo = await normalize(source, { maxSide: 1024 })
  const key = workspaceFileKey(
    workspaceId,
    "brand-kits",
    kitId,
    `logo-${randomUUID()}.webp`
  )
  await putFile(key, logo.bytes, logo.type)
  try {
    const { previousLogoKey } = await setBrandKitLogo(workspaceId, kitId, key)
    await deleteOldLogo(previousLogoKey)
  } catch (error) {
    // The kit is gone or unchanged; don't leave the new file behind.
    await deleteOldLogo(key)
    throw error
  }
}
