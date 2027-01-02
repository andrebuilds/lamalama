import { z } from "zod"

import { outputDuration, outputLayout, type ClipEdit } from "./edit"
import type { Presentation } from "./schema"
import { hexColorSchema } from "./text"

/**
 * Subtitles. The worker writes what was said and when to
 * `footage.transcript`, in footage time; how they look, and people's
 * corrections, are part of the clip's edit. `subtitleCues` puts them on the
 * video's timeline, so they follow cuts and speed.
 */
export const subtitleLooks = ["highlight", "boxed", "pop"] as const
export type SubtitleLook = (typeof subtitleLooks)[number]
export const subtitlePositions = ["top", "middle", "bottom"] as const
export type SubtitlePosition = (typeof subtitlePositions)[number]

export const subtitleLimits = {
  lines: 2000,
  words: 60,
  word: 80,
  /** × the look's own size. */
  size: { min: 0.6, max: 1.6 },
} as const

export const subtitleWordSchema = z.object({
  text: z.string().min(1).max(subtitleLimits.word),
  startMs: z.number().int().min(0),
  endMs: z.number().int().min(0),
})
export type SubtitleWord = z.output<typeof subtitleWordSchema>

const lineSchema = z.object({
  words: z.array(subtitleWordSchema).min(1).max(subtitleLimits.words),
})
export type SubtitleLine = z.output<typeof lineSchema>

const linesSchema = z.array(lineSchema).max(subtitleLimits.lines)

/** What the worker heard (`footage.transcript`). */
export const transcriptSchema = z.object({
  version: z.literal(1),
  /** New each time: corrections belong to one transcript. */
  id: z.string().min(1).max(40),
  /** Who transcribed it. */
  provider: z.string().max(40),
  /** The words' times were worked out, not given by the service. */
  estimated: z.boolean(),
  lines: linesSchema,
})
export type Transcript = z.output<typeof transcriptSchema>

export function parseTranscript(value: unknown): Transcript | null {
  return transcriptSchema.safeParse(value).data ?? null
}

export const subtitlesSchema = z.object({
  shown: z.boolean(),
  look: z.enum(subtitleLooks),
  position: z.enum(subtitlePositions),
  size: z.number().min(subtitleLimits.size.min).max(subtitleLimits.size.max),
  /** The word being said; null = the brand's colour. */
  color: hexColorSchema.nullable().default(null),
  /** The corrected lines; null = as transcribed. */
  edited: z
    .object({ transcriptId: z.string().min(1).max(40), lines: linesSchema })
    .nullable(),
})
export type SubtitleSettings = z.output<typeof subtitlesSchema>

/** Once there's a transcript they show: someone asked for it. */
export const defaultSubtitles: SubtitleSettings = {
  shown: true,
  look: "highlight",
  position: "bottom",
  size: 1,
  color: null,
  edited: null,
}

/** A transcript's lines with the corrections made to it. */
export function editedLines(
  settings: SubtitleSettings | undefined,
  transcript: Transcript
): SubtitleLine[] {
  const edited = settings?.edited
  return edited?.transcriptId === transcript.id
    ? edited.lines
    : transcript.lines
}

/** The lines to show; undefined when there are none or they're hidden. */
export function subtitleLines(
  presentation: Presentation,
  transcript: Transcript | null
): SubtitleLine[] | undefined {
  if (!transcript || presentation.subtitles?.shown === false) return undefined
  const lines = editedLines(presentation.subtitles, transcript)
  return lines.length > 0 ? lines : undefined
}

// ── Lines ───────────────────────────────────────────────────────────────────

const rules = {
  /** Characters in a line: one row on a wide video, two on a tall one. */
  chars: 42,
  lineMs: 6000,
  /** A pause that starts a new line. */
  pauseMs: 700,
  /** How long a line stays after its last word. */
  holdMs: 500,
  /** Shorter gaps between lines are closed: no flicker. */
  gapMs: 800,
  shortWords: 3,
  shortChars: 18,
} as const

const textOf = (words: { text: string }[]) =>
  words.map((word) => word.text).join(" ")

export const lineText = (line: SubtitleLine) => textOf(line.words)

const endsSentence = (word: string) => /[.!?…。！？]["'”’)\]]*$/u.test(word)

const endsClause = (word: string) => /[,;:،、，]["'”’)\]]*$/u.test(word)

/** Words → lines: a new one at a pause and after a sentence, and long
 * sentences in lines of about the same length, never a word on its own. */
export function groupWords(words: SubtitleWord[]): SubtitleLine[] {
  const sentences: SubtitleWord[][] = []
  for (const word of words) {
    const last = sentences.at(-1)?.at(-1)
    if (
      last &&
      word.startMs - last.endMs < rules.pauseMs &&
      !endsSentence(last.text)
    ) {
      sentences.at(-1)!.push(word)
    } else {
      sentences.push([word])
    }
  }
  return sentences.flatMap(breakSentence)
}

/** The breaks that leave the least room unused, better after a comma. */
function breakSentence(words: SubtitleWord[]): SubtitleLine[] {
  // best[n]: the cheapest way to break the first n words, and where its
  // last line starts.
  const best = [{ cost: 0, from: 0 }]
  for (let end = 1; end <= words.length; end++) {
    let found = { cost: Number.POSITIVE_INFINITY, from: end - 1 }
    let chars = -1
    for (let from = end - 1; from >= 0; from--) {
      chars += words[from]!.text.length + 1
      const fits =
        chars <= rules.chars &&
        words[end - 1]!.endMs - words[from]!.startMs <= rules.lineMs
      // A word longer than a line gets one of its own.
      if (!fits && from < end - 1) break
      const clause = end < words.length && endsClause(words[end - 1]!.text)
      const cost =
        best[from]!.cost +
        Math.max(0, rules.chars - chars) ** 2 -
        (clause ? rules.chars * 5 : 0)
      if (cost < found.cost) found = { cost, from }
    }
    best.push(found)
  }
  const lines: SubtitleLine[] = []
  for (let end = words.length; end > 0; end = best[end]!.from) {
    lines.unshift({ words: words.slice(best[end]!.from, end) })
  }
  return lines
}

// ── On the video's timeline ─────────────────────────────────────────────────

/** A line in the video's own time. `index` is its place in the lines. */
export type SubtitleCue = {
  index: number
  startMs: number
  endMs: number
  words: SubtitleWord[]
}

/**
 * The lines in the video's time: words in cut parts are gone, and the rest
 * follow the speed. A word across a cut goes where its middle is.
 */
export function subtitleCues(
  lines: SubtitleLine[],
  edit: ClipEdit,
  durationMs: number
): SubtitleCue[] {
  const layout = outputLayout(edit, durationMs)
  const total = outputDuration(edit, durationMs)
  const cues = lines.flatMap((line, index): SubtitleCue[] => {
    const words = line.words.flatMap((word): SubtitleWord[] => {
      const middle = (word.startMs + word.endMs) / 2
      const part = layout.find((p) => middle >= p.startMs && middle < p.endMs)
      if (!part) return []
      const at = (ms: number) =>
        Math.round(
          part.outStartMs +
            (Math.min(part.endMs, Math.max(part.startMs, ms)) - part.startMs) /
              part.speed
        )
      return [
        { text: word.text, startMs: at(word.startMs), endMs: at(word.endMs) },
      ]
    })
    return words.length > 0
      ? [
          {
            index,
            startMs: words[0]!.startMs,
            endMs: words.at(-1)!.endMs,
            words,
          },
        ]
      : []
  })
  return cues.map((cue, i) => {
    const next = cues[i + 1]?.startMs ?? total
    const endMs =
      next - cue.endMs < rules.gapMs
        ? next
        : Math.min(next, cue.endMs + rules.holdMs)
    return { ...cue, endMs: Math.round(Math.max(cue.startMs + 1, endMs)) }
  })
}

/** The same cues, a few words at a time. */
export function shortCues(cues: SubtitleCue[]): SubtitleCue[] {
  return cues.flatMap((cue) => {
    const groups: SubtitleWord[][] = []
    for (const word of cue.words) {
      const group = groups.at(-1)
      if (
        group &&
        group.length < rules.shortWords &&
        textOf([...group, word]).length <= rules.shortChars
      ) {
        group.push(word)
      } else {
        groups.push([word])
      }
    }
    return groups.map((words, i) => ({
      index: cue.index,
      startMs: words[0]!.startMs,
      endMs: groups[i + 1]?.[0]!.startMs ?? cue.endMs,
      words,
    }))
  })
}

// ── Corrections ─────────────────────────────────────────────────────────────

const split = (text: string) => text.split(/\s+/).filter(Boolean)

/** `texts` over `startMs`–`endMs`, each as long as its letters take. */
export function spreadWords(
  texts: string[],
  startMs: number,
  endMs: number
): SubtitleWord[] {
  const weights = texts.map((text) => text.length + 1)
  const total = weights.reduce((sum, n) => sum + n, 0)
  let before = 0
  return texts.map((text, i) => {
    const from = startMs + ((endMs - startMs) * before) / total
    before += weights[i]!
    const to = startMs + ((endMs - startMs) * before) / total
    const start = Math.round(from)
    return { text, startMs: start, endMs: Math.max(start + 1, Math.round(to)) }
  })
}

/**
 * The line with its text corrected. Words that stay keep their time; the
 * changed ones share the time of those they replace. Null when nothing is
 * left.
 */
export function retimeLine(
  line: SubtitleLine,
  text: string
): SubtitleLine | null {
  const { words } = line
  const texts = split(text)
    .slice(0, subtitleLimits.words)
    .map((word) => word.slice(0, subtitleLimits.word))
  if (texts.length === 0) return null
  const shorter = Math.min(words.length, texts.length)
  let head = 0
  while (head < shorter && words[head]!.text === texts[head]) head++
  let tail = 0
  while (
    tail < shorter - head &&
    words.at(-1 - tail)!.text === texts.at(-1 - tail)
  ) {
    tail++
  }
  const added = texts.slice(head, texts.length - tail)
  if (added.length === 0) {
    return {
      words: [...words.slice(0, head), ...words.slice(words.length - tail)],
    }
  }
  // Only added, none replaced: make room in the word before (or after).
  if (head + tail === words.length) {
    if (head > 0) head--
    else tail--
  }
  const replaced = words.slice(head, words.length - tail)
  return {
    words: [
      ...words.slice(0, head),
      ...spreadWords(
        texts.slice(head, texts.length - tail),
        replaced[0]!.startMs,
        replaced.at(-1)!.endMs
      ),
      ...words.slice(words.length - tail),
    ],
  }
}

/** Changes a word or a phrase in every line. Whole words, any case. */
export function replaceEverywhere(
  lines: SubtitleLine[],
  find: string,
  replacement: string
): { lines: SubtitleLine[]; count: number } {
  const words = split(find)
  if (words.length === 0) return { lines, count: 0 }
  const literal = words
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s+")
  // \b only knows English letters.
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])${literal}(?![\\p{L}\\p{N}])`,
    "giu"
  )
  let count = 0
  const next = lines.flatMap((line) => {
    let found = false
    const text = lineText(line).replace(pattern, () => {
      found = true
      count++
      return replacement
    })
    if (!found) return [line]
    const changed = retimeLine(line, text)
    return changed ? [changed] : []
  })
  return { lines: next, count }
}

// ── Files ───────────────────────────────────────────────────────────────────

function timestamp(ms: number, decimal: "," | ".") {
  const pad = (n: number, size = 2) => String(Math.floor(n)).padStart(size, "0")
  return `${pad(ms / 3_600_000)}:${pad((ms / 60_000) % 60)}:${pad((ms / 1000) % 60)}${decimal}${pad(ms % 1000, 3)}`
}

export function toSrt(cues: SubtitleCue[]) {
  return cues
    .map(
      (cue, i) =>
        `${i + 1}\n${timestamp(cue.startMs, ",")} --> ${timestamp(cue.endMs, ",")}\n${textOf(cue.words)}\n`
    )
    .join("\n")
}

export function toVtt(cues: SubtitleCue[]) {
  const escape = (text: string) =>
    text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  return `WEBVTT\n\n${cues
    .map(
      (cue) =>
        `${timestamp(cue.startMs, ".")} --> ${timestamp(cue.endMs, ".")}\n${escape(textOf(cue.words))}\n`
    )
    .join("\n")}`
}
