import { describe, expect, it } from "vitest"

import {
  estimateWords,
  findSilences,
  speechChunks,
  speechRanges,
  speechSampleRate,
  toWav,
} from "../lib/speech"

/** Seconds of sound, each at a loudness 0–1 (a tone with a little noise). */
function sound(...seconds: number[]) {
  const samples = new Int16Array(seconds.length * speechSampleRate)
  for (let i = 0; i < samples.length; i++) {
    const level = seconds[Math.floor(i / speechSampleRate)]!
    samples[i] = Math.round(Math.sin(i * 0.08) * level * 32767)
  }
  return samples
}

describe("findSilences", () => {
  it("finds the pauses, whether the microphone is loud or quiet", () => {
    for (const level of [0.8, 0.02]) {
      expect(findSilences(sound(level, 0, 0, level))).toEqual([
        { startMs: 1000, endMs: 3000 },
      ])
    }
  })

  it("doesn't take a room's noise for speech, nor for silence when it's all there is", () => {
    expect(findSilences(sound(0.5, 0.005, 0.5))).toEqual([
      { startMs: 1000, endMs: 2000 },
    ])
    expect(findSilences(sound(0, 0))).toEqual([{ startMs: 0, endMs: 2000 }])
  })
})

describe("toWav", () => {
  it("is a mono 16 kHz file with just that piece", () => {
    const samples = Int16Array.from({ length: 32_000 }, (_, i) => i % 1000)
    const wav = Buffer.from(toWav(samples, { startMs: 500, endMs: 1000 }))
    expect(wav.toString("latin1", 0, 4)).toBe("RIFF")
    expect(wav.readUInt32LE(24)).toBe(16_000)
    expect(wav.readUInt32LE(40)).toBe(8000 * 2)
    expect(wav.length).toBe(44 + 16_000)
    expect(wav.readInt16LE(44)).toBe(samples[8000])
  })
})

describe("speechRanges", () => {
  it("is what's left between the silences", () => {
    expect(
      speechRanges(
        [
          { startMs: 0, endMs: 1000 },
          { startMs: 4000, endMs: 5000 },
        ],
        8000
      )
    ).toEqual([
      { startMs: 1000, endMs: 4000 },
      { startMs: 5000, endMs: 8000 },
    ])
    expect(speechRanges([], 3000)).toEqual([{ startMs: 0, endMs: 3000 }])
  })

  it("has none in a silent clip, and ignores clicks", () => {
    expect(speechRanges([{ startMs: 0, endMs: 8000 }], 8000)).toEqual([])
    expect(
      speechRanges(
        [
          { startMs: 0, endMs: 3000 },
          { startMs: 3060, endMs: 8000 },
        ],
        8000
      )
    ).toEqual([])
  })
})

describe("speechChunks", () => {
  const speech = [
    { startMs: 1000, endMs: 20_000 },
    { startMs: 21_000, endMs: 40_000 },
    { startMs: 60_000, endMs: 70_000 },
  ]

  it("fits whole stretches in each piece, and cuts in the pauses", () => {
    const chunks = speechChunks(speech, { durationMs: 70_000, maxMs: 45_000 })
    expect(chunks).toEqual([
      // A little of the silence around it, so no word loses its edge.
      { startMs: 800, endMs: 40_200, speech: speech.slice(0, 2) },
      { startMs: 59_800, endMs: 70_000, speech: speech.slice(2) },
    ])
  })

  it("cuts a stretch without pauses when it's too long", () => {
    const chunks = speechChunks([{ startMs: 0, endMs: 100_000 }], {
      durationMs: 100_000,
      maxMs: 45_000,
    })
    expect(chunks.length).toBe(3)
    expect(chunks[0]!.startMs).toBe(0)
    expect(chunks.at(-1)!.endMs).toBe(100_000)
    chunks.forEach((chunk, i) => {
      expect(chunk.endMs - chunk.startMs).toBeLessThanOrEqual(45_400)
      // No sound is sent twice: a word would show up twice.
      if (i > 0) {
        expect(chunk.startMs).toBeGreaterThanOrEqual(chunks[i - 1]!.endMs)
      }
    })
  })

  it("never overlaps across a short pause", () => {
    const chunks = speechChunks(
      [
        { startMs: 0, endMs: 14_000 },
        { startMs: 14_300, endMs: 28_000 },
      ],
      { durationMs: 28_000, maxMs: 15_000 }
    )
    expect(chunks.length).toBe(2)
    expect(chunks[0]!.endMs).toBeLessThanOrEqual(chunks[1]!.startMs)
  })
})

describe("estimateWords", () => {
  it("spreads the words over the speech, not the pauses", () => {
    const words = estimateWords("aaaa bbbb cccc dddd", [
      { startMs: 0, endMs: 1000 },
      { startMs: 5000, endMs: 6000 },
    ])
    expect(words.map((w) => w.text)).toEqual(["aaaa", "bbbb", "cccc", "dddd"])
    expect(words[1]).toMatchObject({ startMs: 500, endMs: 1000 })
    expect(words[2]).toMatchObject({ startMs: 5000, endMs: 5500 })
  })

  it("starts a sentence after the pause nearest to it", () => {
    // By letters alone "Then" would start at 1.6s, before the pause.
    const words = estimateWords("Open it now. Then we wait here", [
      { startMs: 0, endMs: 2000 },
      { startMs: 3000, endMs: 5000 },
    ])
    expect(words.find((w) => w.text === "Then")!.startMs).toBe(3000)
  })

  it("has nothing to say about nothing", () => {
    expect(estimateWords("  ", [{ startMs: 0, endMs: 10 }])).toEqual([])
    expect(estimateWords("hello", [])).toEqual([])
  })
})
