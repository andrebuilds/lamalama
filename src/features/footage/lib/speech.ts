import { spreadWords, type SubtitleWord } from "@/shared/motion"

/** Pure parts of the transcription: where people speak, and when. */

export type Range = { startMs: number; endMs: number }

export const speechRules = {
  /** Shorter sounds are clicks and knocks. */
  minSpeechMs: 120,
  /** Silence kept around a piece, so no word loses its edge. */
  paddingMs: 200,
} as const

const R = speechRules

/** The sound we transcribe: mono, 16-bit, enough for speech. */
export const speechSampleRate = 16_000

/** The clip's sound as raw samples (`speechSampleRate`, s16le). */
export function speechAudioArgs(input: string, output: string) {
  return [
    "-i",
    input,
    "-map",
    "0:a:0",
    "-ac",
    "1",
    "-ar",
    String(speechSampleRate),
    "-f",
    "s16le",
    output,
  ]
}

const windowMs = 20
/** Quieter than this at its loudest, and nobody is speaking. */
const silentDb = -60

/**
 * Where nobody speaks for `minMs`. Measured against the clip's own voice:
 * a quiet microphone isn't silence, and a noisy room has fewer pauses.
 */
export function findSilences(samples: Int16Array, minMs = 200): Range[] {
  const size = (speechSampleRate * windowMs) / 1000
  const levels: number[] = []
  for (let at = 0; at < samples.length; at += size) {
    const end = Math.min(samples.length, at + size)
    let sum = 0
    for (let i = at; i < end; i++) sum += (samples[i]! / 32768) ** 2
    levels.push(10 * Math.log10(sum / (end - at) + 1e-12))
  }
  // As loud as the loudest half second: a single knock doesn't count.
  const loud = [...levels].sort((a, b) => b - a)[
    Math.min(levels.length - 1, 500 / windowMs)
  ]
  const durationMs = Math.round((samples.length * 1000) / speechSampleRate)
  if (loud === undefined || loud < silentDb) {
    return [{ startMs: 0, endMs: durationMs }]
  }
  const threshold = Math.max(silentDb, loud - 28)
  const silences: Range[] = []
  let from: number | null = null
  for (let i = 0; i <= levels.length; i++) {
    const quiet = i < levels.length && levels[i]! < threshold
    if (quiet) from ??= i
    else if (from !== null) {
      const silence = {
        startMs: from * windowMs,
        endMs: Math.min(durationMs, i * windowMs),
      }
      if (silence.endMs - silence.startMs >= minMs) silences.push(silence)
      from = null
    }
  }
  return silences
}

/** A piece of the samples as a WAV file. */
export function toWav(samples: Int16Array, range: Range): Uint8Array {
  const index = (ms: number) => Math.round((ms * speechSampleRate) / 1000)
  const piece = samples.subarray(index(range.startMs), index(range.endMs))
  const wav = Buffer.alloc(44 + piece.length * 2)
  wav.write("RIFF", 0)
  wav.writeUInt32LE(36 + piece.length * 2, 4)
  wav.write("WAVEfmt ", 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20) // PCM
  wav.writeUInt16LE(1, 22) // mono
  wav.writeUInt32LE(speechSampleRate, 24)
  wav.writeUInt32LE(speechSampleRate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write("data", 36)
  wav.writeUInt32LE(piece.length * 2, 40)
  piece.forEach((sample, i) => wav.writeInt16LE(sample, 44 + i * 2))
  return wav
}

/** What's left between the silences. */
export function speechRanges(silences: Range[], durationMs: number): Range[] {
  const ranges: Range[] = []
  let from = 0
  for (const silence of [...silences].sort((a, b) => a.startMs - b.startMs)) {
    ranges.push({ startMs: from, endMs: silence.startMs })
    from = Math.max(from, silence.endMs)
  }
  ranges.push({ startMs: from, endMs: durationMs })
  return ranges.filter((r) => r.endMs - r.startMs >= R.minSpeechMs)
}

/** A piece of the sound to transcribe, and the speech in it. */
export type SpeechChunk = Range & { speech: Range[] }

/**
 * The speech in pieces of at most `maxMs`, cut in the pauses. Long files
 * come back with parts missing from some services, and long silences make
 * them invent words: neither is sent. Pieces never overlap.
 */
export function speechChunks(
  speech: Range[],
  { durationMs, maxMs }: { durationMs: number; maxMs: number }
): SpeechChunk[] {
  const pieces = speech.flatMap((range) => {
    const length = range.endMs - range.startMs
    const count = Math.ceil(length / maxMs)
    return Array.from({ length: count }, (_, i) => ({
      startMs: Math.round(range.startMs + (length * i) / count),
      endMs: Math.round(range.startMs + (length * (i + 1)) / count),
    }))
  })
  const groups: Range[][] = []
  for (const piece of pieces) {
    const group = groups.at(-1)
    if (group && piece.endMs - group[0]!.startMs <= maxMs) group.push(piece)
    else groups.push([piece])
  }
  return groups.map((group, i) => {
    const startMs = group[0]!.startMs
    const endMs = group.at(-1)!.endMs
    // Half the pause at most: the other half is the neighbour's.
    const before = startMs - (groups[i - 1]?.at(-1)!.endMs ?? 0)
    const after = (groups[i + 1]?.[0]!.startMs ?? durationMs) - endMs
    return {
      startMs: Math.round(
        startMs - Math.min(R.paddingMs, i > 0 ? before / 2 : before)
      ),
      endMs: Math.round(
        endMs + Math.min(R.paddingMs, i < groups.length - 1 ? after / 2 : after)
      ),
      speech: group,
    }
  })
}

const endsPhrase = (word: string) => /[.!?…,;:]["'”’)\]]*$/u.test(word)

/**
 * Words without times, over the speech they were heard in: each as long as
 * its letters take, and a phrase that ends near a pause ends at the pause.
 */
export function estimateWords(text: string, speech: Range[]): SubtitleWord[] {
  const texts = text.split(/\s+/).filter(Boolean)
  const spoken = speech.reduce((sum, r) => sum + r.endMs - r.startMs, 0)
  if (texts.length === 0 || spoken <= 0) return []
  const weight = (words: string[]) =>
    words.reduce((sum, word) => sum + word.length + 1, 0)

  // Share the words between the stretches, in order.
  const words: SubtitleWord[] = []
  let rest = texts
  let restSpoken = spoken
  speech.forEach((range, i) => {
    if (rest.length === 0) return
    const length = range.endMs - range.startMs
    let count = rest.length
    if (i < speech.length - 1) {
      const wanted = (weight(rest) * length) / restSpoken
      // The best place to stop: near what the time allows, and better
      // where a phrase ends.
      let best = Number.POSITIVE_INFINITY
      for (let n = 0, sum = 0; n <= rest.length; n++) {
        const off = Math.abs(sum - wanted) / Math.max(12, wanted)
        const cost = off - (n > 0 && endsPhrase(rest[n - 1]!) ? 0.35 : 0)
        if (cost < best) {
          best = cost
          count = n
        }
        sum += n < rest.length ? rest[n]!.length + 1 : 0
      }
    }
    if (count > 0) {
      words.push(
        ...spreadWords(rest.slice(0, count), range.startMs, range.endMs)
      )
    }
    rest = rest.slice(count)
    restSpoken -= length
  })
  return words
}
