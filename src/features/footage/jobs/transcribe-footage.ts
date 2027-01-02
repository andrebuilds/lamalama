import "server-only"

import { randomUUID } from "node:crypto"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { getSubtitleKey } from "@/features/ai-keys/server"
import {
  maxPieceMs,
  transcribeAudio,
  type AiKey,
  type Transcription,
} from "@/shared/ai"
import { AppError } from "@/shared/lib/errors"
import { probeVideo, runFfmpeg } from "@/shared/media"
import {
  groupWords,
  subtitleLimits,
  type SubtitleWord,
  type Transcript,
} from "@/shared/motion"
import { downloadToFile } from "@/shared/storage"

import {
  estimateWords,
  findSilences,
  speechAudioArgs,
  speechChunks,
  speechRanges,
  toWav,
  type SpeechChunk,
} from "../lib/speech"
import {
  failTranscript,
  getFootageForTranscript,
  markTranscribing,
  saveTranscript,
} from "../service"

/** Pieces sent at the same time. */
const atOnce = 3

const noSound = "This clip has no sound, so there’s nothing to write down."
const noSpeech = "We couldn’t hear anyone speaking in this clip."

type Transcribe = (
  audio: Uint8Array,
  options: { aiKey: AiKey; signal: AbortSignal }
) => Promise<Transcription>

/**
 * Transcribes a clip for subtitles on the workspace's key: finds where
 * people speak, sends just that in short pieces, and saves the lines in
 * footage time. Anything the service refuses ends it with a message;
 * storage or ffmpeg trouble throws so the queue retries.
 */
export async function transcribeFootage(
  { footageId }: { footageId: string },
  {
    signal,
    isLastAttempt,
    transcribe = transcribeAudio,
  }: { signal: AbortSignal; isLastAttempt: boolean; transcribe?: Transcribe }
) {
  const clip = await getFootageForTranscript(footageId)
  if (!clip?.videoKey || !clip.durationMs) return
  await markTranscribing(footageId)

  const dir = await mkdtemp(join(tmpdir(), `lamalama-speech-${footageId}-`))
  try {
    const aiKey = await getSubtitleKey(clip.workspaceId)
    if (!aiKey) {
      throw new AppError(
        "NO_API_KEY",
        "None of this workspace’s keys can transcribe audio. Add one in Settings → AI keys."
      )
    }
    const video = join(dir, "video.mp4")
    await downloadToFile(clip.videoKey, video)
    const info = await probeVideo(video, { signal })
    if (!info) throw new Error("Couldn't read the converted clip")
    if (!info.hasAudio) throw new AppError("VALIDATION", noSound)

    const file = join(dir, "sound.pcm")
    await runFfmpeg(speechAudioArgs(video, file), {
      timeoutMs: 5 * 60 * 1000,
      signal,
    })
    const bytes = await readFile(file)
    const samples = new Int16Array(
      bytes.buffer,
      bytes.byteOffset,
      Math.floor(bytes.byteLength / 2)
    )
    const { durationMs } = clip
    const chunks = speechChunks(
      speechRanges(findSilences(samples), durationMs),
      { durationMs, maxMs: maxPieceMs(aiKey.provider) }
    )
    const heard = await inOrder(chunks, atOnce, async (chunk) =>
      wordsOf(chunk, await transcribe(toWav(samples, chunk), { aiKey, signal }))
    )
    const lines = groupWords(
      heard
        .flatMap(({ words }) => words)
        .map((word) => ({
          ...word,
          text: word.text.slice(0, subtitleLimits.word),
        }))
    ).slice(0, subtitleLimits.lines)
    if (lines.length === 0) throw new AppError("VALIDATION", noSpeech)

    await saveTranscript(footageId, {
      version: 1,
      id: randomUUID(),
      provider: aiKey.provider,
      estimated: heard.some(({ estimated }) => estimated),
      lines,
    } satisfies Transcript)
  } catch (error) {
    if (error instanceof AppError) {
      console.warn(
        `[subtitles] clip ${footageId}: ${error.message}`,
        error.cause
      )
      await failTranscript(footageId, error.message)
      return
    }
    if (isLastAttempt) {
      await failTranscript(
        footageId,
        "We couldn’t transcribe this clip. Try again in a moment."
      )
    }
    throw error
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

/** A piece's words in footage time; worked out if the service gave none. */
function wordsOf(
  chunk: SpeechChunk,
  { text, words }: Transcription
): { words: SubtitleWord[]; estimated: boolean } {
  if (!words) {
    return {
      words: estimateWords(text, chunk.speech),
      estimated: text !== "",
    }
  }
  const at = (ms: number) =>
    Math.min(chunk.endMs, Math.max(chunk.startMs, chunk.startMs + ms))
  return {
    words: words.map((word) => {
      const startMs = at(word.startMs)
      return {
        text: word.text,
        startMs,
        endMs: Math.max(startMs + 1, at(word.endMs)),
      }
    }),
    estimated: false,
  }
}

/** Runs `work` on every item, a few at a time, and keeps their order. */
async function inOrder<T, R>(
  items: T[],
  limit: number,
  work: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  let failed = false
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length && !failed) {
        const index = next++
        try {
          results[index] = await work(items[index]!)
        } catch (error) {
          // The rest would only cost more.
          failed = true
          throw error
        }
      }
    })
  )
  return results
}
