import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { describe, expect, it, vi } from "vitest"

vi.mock("@/shared/jobs", () => ({ enqueue: vi.fn() }))

import { idleWhenQuiet } from "../lib/analysis"
import { parseSilenceLog } from "../lib/processing"

describe("parseSilenceLog", () => {
  it("reads the silent stretches, the last one up to the end", () => {
    const log = [
      "[silencedetect @ 0x1] silence_start: -0.01",
      "[silencedetect @ 0x1] silence_end: 2.5 | silence_duration: 2.51",
      "size=N/A time=00:00:05.00",
      "[silencedetect @ 0x1] silence_start: 7.25",
    ].join("\n")
    expect(parseSilenceLog(log, 10_000)).toEqual([
      { startMs: 0, endMs: 2500 },
      { startMs: 7250, endMs: 10_000 },
    ])
  })

  it("finds none when someone talks all the time", () => {
    expect(parseSilenceLog("size=N/A time=00:00:05.00", 10_000)).toEqual([])
  })
})

describe("idleWhenQuiet", () => {
  const idle = [{ startMs: 1000, endMs: 9000 }]

  it("keeps still stretches of a clip without sound", () => {
    expect(idleWhenQuiet(idle, null)).toEqual(idle)
  })

  it("drops a still stretch someone talks over", () => {
    expect(idleWhenQuiet(idle, [])).toEqual([])
  })

  it("leaves some room around what's said", () => {
    // Talking from 3s to 5s.
    expect(
      idleWhenQuiet(idle, [
        { startMs: 0, endMs: 3000 },
        { startMs: 5000, endMs: 10_000 },
      ])
    ).toEqual([
      { startMs: 1000, endMs: 2800 },
      { startMs: 5200, endMs: 9000 },
    ])
  })

  it("ignores pauses too short to be worth cutting", () => {
    expect(idleWhenQuiet(idle, [{ startMs: 4000, endMs: 5600 }])).toEqual([])
  })
})

describe("analyzeVideo", { timeout: 60_000 }, () => {
  it("never calls a stretch still while there is a voice over it", async () => {
    const { runFfmpeg } = await import("@/shared/media")
    const { analyzeVideo } = await import("../jobs/analyze-footage")
    const dir = await mkdtemp(join(tmpdir(), "lamalama-quiet-"))
    try {
      // 9s of a screen that never changes; a tone from 3s to 6s, and the
      // faint hiss of a microphone all along.
      const video = join(dir, "talk.mp4")
      const inputs = [
        "color=c=0xf5f5f5:duration=9:size=320x180:rate=10",
        "aevalsrc='0.004*(random(0)-0.5)+0.2*sin(880*t)*between(t,3,6)':d=9:s=48000",
      ]
      await runFfmpeg(
        [
          ...inputs.flatMap((input) => ["-f", "lavfi", "-i", input]),
          "-shortest",
          "-pix_fmt",
          "yuv420p",
          video,
        ],
        { timeoutMs: 30_000 }
      )
      const { idle } = await analyzeVideo(
        video,
        { durationMs: 9000, width: 320, height: 180 },
        dir,
        new AbortController().signal
      )
      expect(idle).toHaveLength(2)
      expect(idle[0]!.endMs).toBeLessThanOrEqual(3000)
      expect(idle[1]!.startMs).toBeGreaterThanOrEqual(6000)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
