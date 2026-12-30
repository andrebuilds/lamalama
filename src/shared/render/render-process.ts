// Runs one render in its own Node process (see ./index.ts): Remotion's
// renderer needs React's client build, but the worker runs with the
// "react-server" condition. No "server-only" here for the same reason.
//
// Usage: node --import tsx render-process.ts <job.json>
// job.json: { props, outputPath }. Prints one JSON line per update:
// {"progress":0.42} … then {"durationMs":12345,"timings":{…}}.
import { readFile } from "node:fs/promises"
import { availableParallelism } from "node:os"

import {
  ensureBrowser,
  renderMedia,
  selectComposition,
} from "@remotion/renderer"

import { getBundle } from "./bundle"

/**
 * Limits that keep a render's memory low whatever machine it's on. Left
 * alone, Remotion opens up to 8 browser tabs and keeps decoded frames in
 * as much as half the memory it sees, and the encoder starts threads (each
 * with frames of its own) for every CPU of the host, which in a container
 * can be dozens: a 1-minute export then filled 8 GB and was killed.
 */
const maxTabs = 2
const frameCacheBytes = 512 * 1024 ** 2
const encoderThreads = 4

const send = (message: object) =>
  process.stdout.write(`${JSON.stringify(message)}\n`)

async function main() {
  const job = JSON.parse(await readFile(process.argv[2]!, "utf8")) as {
    props: Record<string, unknown>
    outputPath: string
  }
  await ensureBrowser()
  const startedAt = Date.now()
  const serveUrl = await getBundle()
  const bundledAt = Date.now()
  // Loading the clips from storage can be slow; frames wait up to a minute.
  const timeoutInMilliseconds = 60_000
  const composition = await selectComposition({
    serveUrl,
    id: "Video",
    inputProps: job.props,
    timeoutInMilliseconds,
    logLevel: "warn",
  })
  const openedAt = Date.now()
  let firstFrameAt = 0
  let sent = -1
  await renderMedia({
    serveUrl,
    composition,
    inputProps: job.props,
    codec: "h264",
    // The standard colours of HD video, tagged as such, which every player
    // shows right; frames as high-quality JPEGs (the default 80 softens
    // small UI text), which take less memory than raw ones.
    pixelFormat: "yuv420p",
    colorSpace: "bt709",
    jpegQuality: 92,
    disableSharedMemoryCapture: true,
    concurrency: Math.min(maxTabs, availableParallelism()),
    offthreadVideoCacheSizeInBytes: frameCacheBytes,
    ffmpegOverride: ({ args }) => [
      ...args.slice(0, -1),
      "-threads",
      String(encoderThreads),
      args.at(-1)!,
    ],
    outputLocation: job.outputPath,
    timeoutInMilliseconds,
    onProgress: ({ progress, renderedFrames }) => {
      if (renderedFrames > 0) firstFrameAt ||= Date.now()
      // Whole percents only.
      const percent = Math.floor(progress * 100)
      if (percent === sent) return
      sent = percent
      send({ progress })
    },
    licenseKey: process.env.REMOTION_LICENSE_KEY || null,
    logLevel: "warn",
  })
  const endedAt = Date.now()
  send({
    // Where the time went, for the worker's log.
    timings: {
      frames: composition.durationInFrames,
      fps: composition.fps,
      bundleMs: bundledAt - startedAt,
      openMs: openedAt - bundledAt,
      firstFrameMs: firstFrameAt - openedAt,
      renderMs: endedAt - firstFrameAt,
    },
    durationMs: Math.round(
      (composition.durationInFrames / composition.fps) * 1000
    ),
  })
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(
      error instanceof Error ? (error.stack ?? error.message) : error
    )
    process.exit(1)
  }
)
