import "server-only"

import { createWriteStream, openAsBlob } from "node:fs"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import type { ReadableStream as NodeReadableStream } from "node:stream/web"

import { Files } from "files-sdk"
import { neon } from "files-sdk/neon"

import { env } from "@/shared/config/env"

import { storageFailed } from "./errors"
import { MEDIA_BUCKET } from "./keys"
import { abortUnfinishedUploads } from "./multipart"
import { createUrlCache } from "./url-cache"

/** Signed download links last this long unless a caller asks for less. */
const DEFAULT_URL_EXPIRY_SECONDS = 60 * 60

/** The same link for repeated requests (see url-cache.ts). */
const reuse = createUrlCache({ maxEntries: 5000 })

let client: Files | undefined
const files = () =>
  (client ??= new Files({
    adapter: neon({
      bucket: MEDIA_BUCKET,
      endpoint: env.AWS_ENDPOINT_URL_S3,
      region: env.AWS_REGION,
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
    }),
  }))

/** Stores a file in the private media bucket. Keys come from workspaceFileKey. */
export async function putFile(
  key: string,
  body: Blob | Uint8Array,
  contentType: string
) {
  try {
    await files().upload(key, body, { contentType })
  } catch (error) {
    throw storageFailed(error)
  }
}

/** A short-lived signed download URL (the bucket is never public, §11). */
export async function signedFileUrl(
  key: string,
  expiresInSeconds = DEFAULT_URL_EXPIRY_SECONDS
) {
  // No responseContentDisposition: Neon's storage ignores it (checked
  // 2026-09-28). Downloads that need a file name go through our own route.
  try {
    return await reuse(key, expiresInSeconds, () =>
      files().url(key, { expiresIn: expiresInSeconds })
    )
  } catch (error) {
    throw storageFailed(error)
  }
}

/** Deletes a file. Deleting a key that doesn't exist is not an error. */
export async function deleteFile(key: string) {
  try {
    await files().delete(key)
  } catch (error) {
    throw storageFailed(error)
  }
}

/** The stored file's size in bytes, or null if there's no such file. */
export async function fileSize(key: string) {
  try {
    if (!(await files().exists(key))) return null
    return (await files().head(key)).size
  } catch (error) {
    throw storageFailed(error)
  }
}

/**
 * Deletes every file whose key starts with `prefix` (a folder, ending "/"),
 * and drops any upload still in progress there.
 */
export async function deleteFolder(prefix: string) {
  if (!prefix.endsWith("/")) throw new Error("A folder prefix ends with /")
  await abortUnfinishedUploads(prefix)
  try {
    let cursor: string | undefined
    do {
      const page = await files().list({ prefix, cursor })
      if (page.items.length > 0) {
        await files().delete(page.items.map((item) => item.key))
      }
      cursor = page.cursor
    } while (cursor)
  } catch (error) {
    throw storageFailed(error)
  }
}

/** Streams a stored file to a local path (the worker's temp folder). */
export async function downloadToFile(key: string, path: string) {
  try {
    const file = await files().download(key)
    await pipeline(
      Readable.fromWeb(file.stream() as NodeReadableStream),
      createWriteStream(path)
    )
  } catch (error) {
    throw storageFailed(error)
  }
}

/** Uploads a local file without reading it all into memory. */
export async function uploadFromFile(
  key: string,
  path: string,
  contentType: string
) {
  try {
    await files().upload(key, await openAsBlob(path, { type: contentType }), {
      contentType,
    })
  } catch (error) {
    throw storageFailed(error)
  }
}
