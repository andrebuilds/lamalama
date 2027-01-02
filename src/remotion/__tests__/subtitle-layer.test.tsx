import { describe, expect, it } from "vitest"

import {
  defaultWebcam,
  luminance,
  subtitleCues,
  webcamBox,
  type WebcamSettings,
} from "@/shared/motion"

import { cueAt, subtitleBox, wordAt } from "../components/SubtitleLayer"
import { spokenColors } from "../components/TextLayer"

const wide = { width: 1920, height: 1080 }
const tall = { width: 1080, height: 1920 }

describe("the word being said", () => {
  const [cue] = subtitleCues(
    [
      {
        words: [
          { text: "one", startMs: 1000, endMs: 1200 },
          { text: "two", startMs: 1600, endMs: 1900 },
        ],
      },
    ],
    { parts: [] },
    10_000
  )

  it("stays lit until the next one starts", () => {
    expect(wordAt(cue!, 1100)).toBe(0)
    expect(wordAt(cue!, 1500)).toBe(0)
    expect(wordAt(cue!, 1600)).toBe(1)
    expect(cueAt([cue!], 999)).toBeUndefined()
    expect(cueAt([cue!], 2000)).toBe(cue)
  })
})

describe("spokenColors", () => {
  const contrast = (hex: string) => (luminance(hex) + 0.05) / (0.0085 + 0.05)

  it("is the brand's colour, lighter when it wouldn't read", () => {
    const purple = spokenColors(["#1e1b4b", "#7c3aed"])
    expect(purple.box).toBe("#7c3aed")
    expect(purple.text).not.toBe("#7c3aed")
    expect(contrast(purple.text)).toBeGreaterThan(6)
    expect(spokenColors(["#34d399"]).text).toBe("#34d399")
  })

  it("is exactly the one someone chose", () => {
    expect(spokenColors(["#7c3aed"], "#facc15")).toEqual({
      text: "#facc15",
      box: "#facc15",
      onBox: "#15171c",
    })
    expect(spokenColors(["#7c3aed"], "#1e1b4b").text).toBe("#1e1b4b")
  })

  it("isn't a grey nobody would tell from the other words", () => {
    for (const accents of [["#ffffff", "#e5e7eb"], ["#000000"], []]) {
      expect(spokenColors(accents).text).toBe("#facc15")
    }
  })
})

describe("subtitleBox", () => {
  /** The box of the words, never touching the bubble. */
  function clear(webcam: WebcamSettings, stage: typeof wide) {
    const { maxWidth, offset } = subtitleBox(
      { position: "bottom" },
      webcam,
      stage
    )
    const bubble = webcamBox(webcam, { ...stage, zoom: 1 })
    const right = stage.width / 2 + maxWidth / 2
    const bottom = stage.height - offset
    return right <= bubble.left || bottom <= bubble.top
  }

  it("leaves the webcam alone in every shape and size", () => {
    for (const stage of [wide, tall, { width: 1080, height: 1080 }]) {
      for (const size of [0.12, 0.26, 0.4]) {
        expect(clear({ ...defaultWebcam, size }, stage)).toBe(true)
      }
    }
  })

  it("has the whole width when the bubble is elsewhere, hidden or not there", () => {
    const free = subtitleBox({ position: "bottom" }, null, wide)
    for (const webcam of [
      { ...defaultWebcam, position: "top-left" as const },
      { ...defaultWebcam, shown: false },
    ]) {
      expect(subtitleBox({ position: "bottom" }, webcam, wide)).toEqual(free)
    }
  })
})
