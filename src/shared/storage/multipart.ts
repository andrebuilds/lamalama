import "server-only"

import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  ListMultipartUploadsCommand,
  ListPartsCommand,
  S3Client,
  UploadPartCommand,
  type Part,
} from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"

import { env } from "@/shared/config/env"
import { AppError } from "@/shared/lib/errors"

import { storageFailed } from "./errors"
import { MEDIA_BUCKET } from "./keys"

/**
 * Browser uploads in parts. Neon caps a single signed POST at 100 MiB, so
 * big clips go up as a multipart upload: the browser PUTs each part to its
 * own signed URL (several at once, retrying only the part that failed) and
 * the server stitches them together. Every part URL is signed with its exact
 * length, so storage refuses anything bigger than the declared file.
 */

/** 16 MiB: 64 parts for a 1 GB clip; S3 wants at least 5 MiB but the last. */
export const UPLOAD_PART_BYTES = 16 * 1024 * 1024

let client: S3Client | undefined
const s3 = () =>
  (client ??= new S3Client({
    forcePathStyle: true, // required by Neon (and MinIO)
    endpoint: env.AWS_ENDPOINT_URL_S3,
    region: env.AWS_REGION,
    credentials: {
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
    },
    // No checksum in signed part URLs: the browser can't compute it.
    requestChecksumCalculation: "WHEN_REQUIRED",
  }))

function partSizes(sizeBytes: number) {
  const count = Math.max(1, Math.ceil(sizeBytes / UPLOAD_PART_BYTES))
  return Array.from({ length: count }, (_, i) =>
    i < count - 1 ? UPLOAD_PART_BYTES : sizeBytes - UPLOAD_PART_BYTES * i
  )
}

export type MultipartUpload = {
  uploadId: string
  /** Every part is this long except the last, which takes the rest. */
  partBytes: number
  /** Signed PUT per part, in order; send exactly that slice of the file. */
  parts: { number: number; url: string }[]
}

/** Opens a multipart upload of `sizeBytes` and signs a PUT for each part. */
export async function startMultipartUpload(
  key: string,
  options: { sizeBytes: number; contentType: string; expiresInSeconds: number }
): Promise<MultipartUpload> {
  try {
    const { UploadId } = await s3().send(
      new CreateMultipartUploadCommand({
        Bucket: MEDIA_BUCKET,
        Key: key,
        ContentType: options.contentType,
      })
    )
    if (!UploadId) throw new Error("Storage returned no upload id")

    const parts = await Promise.all(
      partSizes(options.sizeBytes).map(async (size, i) => ({
        number: i + 1,
        url: await getSignedUrl(
          s3(),
          new UploadPartCommand({
            Bucket: MEDIA_BUCKET,
            Key: key,
            UploadId,
            PartNumber: i + 1,
            ContentLength: size,
          }),
          {
            expiresIn: options.expiresInSeconds,
            // Signing the length is what caps each part's size.
            signableHeaders: new Set(["content-length"]),
          }
        ),
      }))
    )
    return { uploadId: UploadId, partBytes: UPLOAD_PART_BYTES, parts }
  } catch (error) {
    throw storageFailed(error)
  }
}

async function uploadedParts(key: string, uploadId: string) {
  const parts: Part[] = []
  let marker: string | undefined
  do {
    const page = await s3().send(
      new ListPartsCommand({
        Bucket: MEDIA_BUCKET,
        Key: key,
        UploadId: uploadId,
        PartNumberMarker: marker,
      })
    )
    parts.push(...(page.Parts ?? []))
    marker = page.IsTruncated ? page.NextPartNumberMarker : undefined
  } while (marker)
  return parts.sort((a, b) => (a.PartNumber ?? 0) - (b.PartNumber ?? 0))
}

/**
 * Joins the parts into the file. Returns false, and drops the parts, when
 * they don't add up to the declared file (a part is missing or the wrong
 * size), or when there's no such upload (already finished or aborted).
 */
export async function completeMultipartUpload(
  key: string,
  uploadId: string,
  sizeBytes: number
) {
  let parts: Part[]
  try {
    parts = await uploadedParts(key, uploadId)
  } catch (error) {
    if (error instanceof Error && error.name === "NoSuchUpload") return false
    throw storageFailed(error)
  }

  const expected = partSizes(sizeBytes)
  const complete =
    parts.length === expected.length &&
    parts.every(
      (part, i) => part.PartNumber === i + 1 && part.Size === expected[i]
    )
  try {
    if (!complete) {
      await abortMultipartUpload(key, uploadId)
      return false
    }
    await s3().send(
      new CompleteMultipartUploadCommand({
        Bucket: MEDIA_BUCKET,
        Key: key,
        UploadId: uploadId,
        MultipartUpload: {
          Parts: parts.map((part) => ({
            PartNumber: part.PartNumber,
            ETag: part.ETag,
          })),
        },
      })
    )
    return true
  } catch (error) {
    throw storageFailed(error)
  }
}

/** Drops an unfinished upload's parts. A missing upload is not an error. */
export async function abortMultipartUpload(key: string, uploadId: string) {
  try {
    await s3().send(
      new AbortMultipartUploadCommand({
        Bucket: MEDIA_BUCKET,
        Key: key,
        UploadId: uploadId,
      })
    )
  } catch (error) {
    if (error instanceof Error && error.name === "NoSuchUpload") return
    throw storageFailed(error)
  }
}

/**
 * Aborts unfinished uploads under `prefix` (all of them when it's empty)
 * started before `startedBefore`. Their parts take space but never show up
 * as files, so nothing else would clean them. Returns how many it aborted.
 */
export async function abortUnfinishedUploads(
  prefix: string,
  startedBefore = new Date()
) {
  let aborted = 0
  try {
    let keyMarker: string | undefined
    let uploadIdMarker: string | undefined
    do {
      const page = await s3().send(
        new ListMultipartUploadsCommand({
          Bucket: MEDIA_BUCKET,
          Prefix: prefix || undefined,
          KeyMarker: keyMarker,
          UploadIdMarker: uploadIdMarker,
        })
      )
      for (const upload of page.Uploads ?? []) {
        if (!upload.Key || !upload.UploadId) continue
        if (!upload.Key.startsWith(prefix)) continue
        if (upload.Initiated && upload.Initiated >= startedBefore) continue
        await abortMultipartUpload(upload.Key, upload.UploadId)
        aborted++
      }
      keyMarker = page.IsTruncated ? page.NextKeyMarker : undefined
      uploadIdMarker = page.IsTruncated ? page.NextUploadIdMarker : undefined
    } while (keyMarker)
  } catch (error) {
    throw error instanceof AppError ? error : storageFailed(error)
  }
  return aborted
}
