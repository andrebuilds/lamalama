/**
 * Browser side of a multipart upload: sends the file to storage in slices,
 * a few at once, each to its own signed URL. A slice that fails (dropped
 * connection, stalled request, storage hiccup) is sent again on its own, after
 * the connection is back, so a long upload survives a flaky network instead
 * of starting over. XHR rather than fetch, which can't report upload progress.
 */

/** Slices in flight at once: enough to fill the uplink, not to swamp it. */
const concurrency = 4
/** Tries per slice before the upload gives up. */
const attempts = 6
/** A request that sends nothing for this long is dropped and retried. */
const stallMs = 60 * 1000

class PartFailed extends Error {
  constructor(
    message: string,
    readonly retryable: boolean
  ) {
    super(message)
  }
}

const aborted = () => new DOMException("Upload cancelled", "AbortError")

function putPart(
  url: string,
  body: Blob,
  options: { onProgress: (bytes: number) => void; signal: AbortSignal }
) {
  return new Promise<void>((resolve, reject) => {
    if (options.signal.aborted) return reject(aborted())

    const xhr = new XMLHttpRequest()
    let stalled = false
    let idle: ReturnType<typeof setTimeout> | undefined
    const watch = () => {
      clearTimeout(idle)
      idle = setTimeout(() => {
        stalled = true
        xhr.abort()
      }, stallMs)
    }
    const cancel = () => xhr.abort()
    const done = () => {
      clearTimeout(idle)
      options.signal.removeEventListener("abort", cancel)
    }

    xhr.open("PUT", url)
    xhr.upload.onprogress = (event) => {
      watch()
      options.onProgress(event.loaded)
    }
    xhr.onload = () => {
      done()
      if (xhr.status >= 200 && xhr.status < 300) return resolve()
      const retryable =
        xhr.status === 408 || xhr.status === 429 || xhr.status >= 500
      reject(
        new PartFailed(`Storage refused the upload (${xhr.status})`, retryable)
      )
    }
    xhr.onerror = () => {
      done()
      reject(new PartFailed("The upload was interrupted", true))
    }
    xhr.onabort = () => {
      done()
      reject(stalled ? new PartFailed("The upload stalled", true) : aborted())
    }
    options.signal.addEventListener("abort", cancel)
    watch()
    xhr.send(body) // a typeless slice: no Content-Type, the length is signed
  })
}

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(aborted())
    const cancel = () => {
      clearTimeout(timer)
      reject(aborted())
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel)
      resolve()
    }, ms)
    signal.addEventListener("abort", cancel, { once: true })
  })
}

/** Resolves once the browser is online (at once if it already is). */
function online(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(aborted())
    if (navigator.onLine) return resolve()
    const back = () => {
      signal.removeEventListener("abort", cancel)
      resolve()
    }
    const cancel = () => {
      window.removeEventListener("online", back)
      reject(aborted())
    }
    window.addEventListener("online", back, { once: true })
    signal.addEventListener("abort", cancel, { once: true })
  })
}

async function sendPart(
  url: string,
  body: Blob,
  options: { onProgress: (bytes: number) => void; signal: AbortSignal }
) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await putPart(url, body, options)
    } catch (error) {
      if (!(error instanceof PartFailed) || !error.retryable) throw error
      if (attempt === attempts) throw error
      options.onProgress(0)
      // 1, 2, 4, 8, 15 s, with jitter so parallel slices don't retry in step.
      const backoff = Math.min(1000 * 2 ** (attempt - 1), 15_000)
      await pause(backoff * (0.75 + Math.random() / 2), options.signal)
      await online(options.signal)
    }
  }
}

/**
 * Sends every part, resolving once storage has them all. Rejects with an
 * AbortError when `signal` cancels it, or with the reason a part gave up;
 * either way the other parts stop.
 */
export async function uploadToStorage(
  upload: { partBytes: number; parts: { number: number; url: string }[] },
  file: Blob,
  options: { onProgress: (fraction: number) => void; signal?: AbortSignal }
) {
  const { parts, partBytes } = upload
  const sent = parts.map(() => 0)
  const report = () =>
    options.onProgress(
      Math.min(
        1,
        sent.reduce((sum, bytes) => sum + bytes, 0) / Math.max(1, file.size)
      )
    )

  const stop = new AbortController()
  const cancel = () => stop.abort()
  if (options.signal?.aborted) stop.abort()
  options.signal?.addEventListener("abort", cancel)

  let next = 0
  const lane = async () => {
    while (next < parts.length) {
      const index = next++
      const start = index * partBytes
      const body = file.slice(start, Math.min(start + partBytes, file.size))
      await sendPart(parts[index].url, body, {
        onProgress: (bytes) => {
          sent[index] = bytes
          report()
        },
        signal: stop.signal,
      })
      sent[index] = body.size
      report()
    }
  }

  try {
    await Promise.all(
      Array.from({ length: Math.min(concurrency, parts.length) }, lane)
    )
  } catch (error) {
    stop.abort()
    throw error
  } finally {
    options.signal?.removeEventListener("abort", cancel)
  }
}
