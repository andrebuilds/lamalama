import { describe, expect, it } from "vitest"

import { defaultPresentation } from "../presets"
import type { ClipEdit, Part } from "../edit"
import {
  defaultSubtitles,
  groupWords,
  lineText,
  parseTranscript,
  replaceEverywhere,
  retimeLine,
  shortCues,
  subtitleCues,
  subtitleLines,
  toSrt,
  toVtt,
  type SubtitleWord,
  type Transcript,
} from "../subtitles"

/** "one two" → words of 400ms, 500ms apart, from `fromMs`. */
const say = (text: string, fromMs = 0, everyMs = 500): SubtitleWord[] =>
  text.split(" ").map((word, i) => ({
    text: word,
    startMs: fromMs + i * everyMs,
    endMs: fromMs + i * everyMs + everyMs - 100,
  }))

const part = (patch: Partial<Part>): Part => ({
  startMs: 0,
  removed: false,
  speed: 1,
  transition: { kind: "cut", durationMs: 0, direction: "left" },
  ...patch,
})

describe("groupWords", () => {
  it("starts a line at a pause, after a sentence and before it gets long", () => {
    const lines = groupWords([
      ...say("Open the invoices page."),
      ...say("Then filter", 2000),
      ...say("by customer", 4500),
    ])
    expect(lines.map(lineText)).toEqual([
      "Open the invoices page.",
      "Then filter",
      "by customer",
    ])
    const long = groupWords(
      say("this is one very long sentence that never stops to breathe at all")
    )
    expect(long.length).toBeGreaterThan(1)
    for (const line of long) expect(lineText(line).length).toBeLessThan(43)
  })

  it("breaks a long sentence evenly, after a comma if it can", () => {
    const text =
      "Hi everyone, today I'm showing you the new dashboard. First I open the settings, then I click on integrations and connect my GitHub account."
    expect(groupWords(say(text, 0, 300)).map(lineText)).toEqual([
      "Hi everyone, today I'm showing",
      "you the new dashboard.",
      "First I open the settings,",
      "then I click on integrations",
      "and connect my GitHub account.",
    ])
  })

  it("keeps a word longer than a line, and every word once", () => {
    const words = say(`a ${"x".repeat(50)} b`)
    expect(groupWords(words).flatMap((line) => line.words)).toEqual(words)
    expect(groupWords([])).toEqual([])
  })
})

describe("subtitleCues", () => {
  const lines = groupWords(say("one two three four"))

  it("plays at the recording's own times without an edit", () => {
    const [cue] = subtitleCues(lines, { parts: [] }, 10_000)
    expect(cue!.words[1]).toEqual({ text: "two", startMs: 500, endMs: 900 })
    // Stays a little after the last word.
    expect(cue!.startMs).toBe(0)
    expect(cue!.endMs).toBeGreaterThan(1900)
  })

  it("drops what was cut and closes the gap", () => {
    const edit: ClipEdit = {
      parts: [
        part({}),
        part({ startMs: 450, removed: true }),
        part({ startMs: 1450 }),
      ],
    }
    const [cue] = subtitleCues(lines, edit, 10_000)
    expect(cue!.words.map((w) => w.text)).toEqual(["one", "four"])
    expect(cue!.words[1]!.startMs).toBe(500)
  })

  it("keeps a word across a cut once, on the side with most of it", () => {
    const edit: ClipEdit = {
      parts: [part({}), part({ startMs: 600, removed: true })],
    }
    const cues = subtitleCues(lines, edit, 10_000)
    expect(cues.flatMap((c) => c.words.map((w) => w.text))).toEqual(["one"])
  })

  it("follows the speed", () => {
    const [cue] = subtitleCues(lines, { parts: [part({ speed: 2 })] }, 10_000)
    expect(cue!.words[3]).toEqual({ text: "four", startMs: 750, endMs: 950 })
  })

  it("never overlaps the next line, nor runs past the video", () => {
    const two = groupWords([...say("Hello there."), ...say("Bye", 1000)])
    const cues = subtitleCues(two, { parts: [] }, 1500)
    expect(cues[0]!.endMs).toBeLessThanOrEqual(cues[1]!.startMs)
    expect(cues[1]!.endMs).toBeLessThanOrEqual(1500)
  })

  it("has none when the whole line was cut", () => {
    const edit: ClipEdit = {
      parts: [part({ removed: true }), part({ startMs: 5000 })],
    }
    expect(subtitleCues(lines, edit, 10_000)).toEqual([])
  })
})

describe("shortCues", () => {
  it("splits a line in a few words at a time, one after another", () => {
    const cues = subtitleCues(
      groupWords(say("one two three four five")),
      { parts: [] },
      10_000
    )
    const short = shortCues(cues)
    expect(short.map((c) => c.words.map((w) => w.text).join(" "))).toEqual([
      "one two three",
      "four five",
    ])
    expect(short[0]!.endMs).toBe(short[1]!.startMs)
    expect(short[1]!.endMs).toBe(cues[0]!.endMs)
  })
})

describe("retimeLine", () => {
  const line = { words: say("send the in voice today") }

  it("keeps the times of the words that didn't change", () => {
    const fixed = retimeLine(line, "send the invoice today")!
    expect(lineText(fixed)).toBe("send the invoice today")
    expect(fixed.words[0]).toEqual(line.words[0])
    expect(fixed.words[3]).toEqual(line.words[4])
    // "in voice" → "invoice": over both words' time.
    expect(fixed.words[2]).toEqual({
      text: "invoice",
      startMs: 1000,
      endMs: 1900,
    })
  })

  it("gives added words some of the time around them, in order", () => {
    const fixed = retimeLine(line, "send the in voice today please now")!
    const times = fixed.words.map((w) => w.startMs)
    expect([...times].sort((a, b) => a - b)).toEqual(times)
    expect(fixed.words.every((w) => w.endMs > w.startMs)).toBe(true)
    expect(fixed.words.at(-1)!.endMs).toBe(line.words.at(-1)!.endMs)
  })

  it("rewrites a whole line in the same time, and removes an empty one", () => {
    const fixed = retimeLine(line, "something else")!
    expect(fixed.words[0]!.startMs).toBe(0)
    expect(fixed.words.at(-1)!.endMs).toBe(2400)
    expect(retimeLine(line, "   ")).toBeNull()
  })
})

describe("replaceEverywhere", () => {
  const lines = groupWords([
    ...say("Lama lama is great."),
    ...say("Try lama Lama, now", 5000),
    ...say("The programma", 9000),
  ])

  it("changes whole words in every line, whatever their case", () => {
    const { lines: next, count } = replaceEverywhere(
      lines,
      "lama lama",
      "LamaLama"
    )
    expect(count).toBe(2)
    expect(next.map(lineText)).toEqual([
      "LamaLama is great.",
      "Try LamaLama, now",
      "The programma",
    ])
  })

  it("leaves parts of words alone, accents included", () => {
    const accented = groupWords(say("è già qui, gi a"))
    expect(replaceEverywhere(accented, "gi", "x").count).toBe(1)
    expect(replaceEverywhere(lines, "gram", "x").count).toBe(0)
  })

  it("takes what people type literally, and ignores nothing", () => {
    const priced = groupWords(say("it costs $5 (five) dollars"))
    const { lines: next } = replaceEverywhere(priced, "$5 (five)", "$& six")
    expect(lineText(next[0]!)).toBe("it costs $& six dollars")
    expect(replaceEverywhere(priced, " ", "x").count).toBe(0)
  })
})

describe("files", () => {
  const cues = subtitleCues(
    groupWords([...say("Hello there."), ...say("Bye <b>", 3_600_500)]),
    { parts: [] },
    4_000_000
  )

  it("writes SRT", () => {
    const srt = toSrt(cues)
    expect(srt).toMatch(
      /^1\n00:00:00,000 --> 00:00:0\d,\d{3}\nHello there\.\n\n2\n01:00:00,500 --> /
    )
    expect(srt.endsWith("\n")).toBe(true)
  })

  it("writes WebVTT, with its markup escaped", () => {
    const vtt = toVtt(cues)
    expect(vtt.startsWith("WEBVTT\n\n00:00:00.000 --> ")).toBe(true)
    expect(vtt).toContain("Bye &lt;b&gt;")
  })
})

describe("subtitleLines", () => {
  const transcript: Transcript = {
    version: 1,
    id: "t2",
    provider: "google",
    estimated: false,
    lines: groupWords(say("Hello")),
  }
  const fixed = [{ words: say("Hallo") }]
  const withSubtitles = (patch: Partial<typeof defaultSubtitles>) => ({
    ...defaultPresentation,
    subtitles: { ...defaultSubtitles, ...patch },
  })

  it("shows what was transcribed until someone corrects it", () => {
    expect(subtitleLines(defaultPresentation, transcript)).toBe(
      transcript.lines
    )
    expect(
      subtitleLines(
        withSubtitles({ edited: { transcriptId: "t2", lines: fixed } }),
        transcript
      )
    ).toBe(fixed)
  })

  it("forgets corrections to an older transcript", () => {
    expect(
      subtitleLines(
        withSubtitles({ edited: { transcriptId: "t1", lines: fixed } }),
        transcript
      )
    ).toBe(transcript.lines)
  })

  it("has none when hidden, empty or never made", () => {
    expect(
      subtitleLines(withSubtitles({ shown: false }), transcript)
    ).toBeUndefined()
    expect(subtitleLines(defaultPresentation, null)).toBeUndefined()
    expect(
      subtitleLines(defaultPresentation, { ...transcript, lines: [] })
    ).toBeUndefined()
  })

  it("reads stored transcripts, and nothing else", () => {
    expect(parseTranscript(JSON.parse(JSON.stringify(transcript)))).toEqual(
      transcript
    )
    expect(parseTranscript({ version: 9 })).toBeNull()
    expect(parseTranscript(null)).toBeNull()
  })
})
