import "server-only"

import { APICallError } from "ai"
import { z } from "zod"

import { AppError } from "@/shared/lib/errors"

import { aiProviders, type AiKey, type AiProviderId } from "./providers"
import { isWorthRetrying, providerError } from "./text"

/** What was said in a piece of sound; `words` is null without their times. */
export type Transcription = {
  text: string
  words: { text: string; startMs: number; endMs: number }[] | null
}

type Service = {
  request: (
    audio: Uint8Array,
    key: string
  ) => { url: string; init: RequestInit }
  read: (body: unknown) => Transcription
}

const base64 = (audio: Uint8Array) => Buffer.from(audio).toString("base64")
const jsonRequest = (headers: Record<string, string>, body: unknown) => ({
  method: "POST",
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
})

/** Words with times we can use, or null if any makes no sense. */
function readWords(
  words: { word: string; start: number; end: number }[]
): Transcription["words"] {
  const spoken = words
    .map(({ word, start, end }) => {
      const startMs = Math.round(start * 1000)
      return {
        text: word.trim(),
        startMs,
        endMs: Math.max(startMs + 1, Math.round(end * 1000)),
      }
    })
    .filter((word) => word.text)
  return spoken.length > 0 &&
    spoken.every((word) => Number.isFinite(word.endMs) && word.startMs >= 0)
    ? spoken
    : null
}

const googleReply = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({
            parts: z
              .array(
                z.object({
                  text: z.string().optional(),
                  audioTranscription: z
                    .object({
                      words: z
                        .array(
                          z.object({
                            word: z.string(),
                            startOffset: z.string().default("0s"),
                            endOffset: z.string().default("0s"),
                          })
                        )
                        .default([]),
                    })
                    .optional(),
                })
              )
              .default([]),
          })
          .optional(),
      })
    )
    .default([]),
})
const textReply = z.object({ text: z.string().default("") })
const wordsReply = z.object({
  words: z.array(
    z.object({ word: z.string(), start: z.number(), end: z.number() })
  ),
})

const services: Partial<Record<AiProviderId, Service>> = {
  google: {
    request: (audio, key) => ({
      url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-transcribe:generateContent",
      init: jsonRequest(
        { "x-goog-api-key": key },
        {
          contents: [
            {
              parts: [
                { inlineData: { mimeType: "audio/wav", data: base64(audio) } },
              ],
            },
          ],
          generationConfig: {
            audioTranscriptionConfig: { wordTimestamp: true },
          },
        }
      ),
    }),
    read: (body) => {
      const parts = googleReply
        .parse(body)
        .candidates.flatMap((candidate) => candidate.content?.parts ?? [])
      const words = readWords(
        parts.flatMap((part) =>
          (part.audioTranscription?.words ?? []).map((w) => ({
            word: w.word,
            // "0.100s"
            start: Number.parseFloat(w.startOffset),
            end: Number.parseFloat(w.endOffset),
          }))
        )
      )
      return {
        text:
          words?.map((word) => word.text).join(" ") ??
          parts
            .map((part) => part.text ?? "")
            .join(" ")
            .trim(),
        words,
      }
    },
  },
  openrouter: {
    request: (audio, key) => ({
      url: "https://openrouter.ai/api/v1/audio/transcriptions",
      init: jsonRequest(
        { authorization: `Bearer ${key}` },
        {
          // Over 90 languages, and it times every word.
          model: "elevenlabs/scribe-v2",
          input_audio: { data: base64(audio), format: "wav" },
          response_format: "verbose_json",
          timestamp_granularities: ["word"],
        }
      ),
    }),
    read: (body) => {
      const timed = wordsReply.safeParse(body).data
      return {
        text: textReply.parse(body).text.trim(),
        words: timed ? readWords(timed.words) : null,
      }
    },
  },
  openai: {
    request: (audio, key) => {
      const form = new FormData()
      // Its models with times shut down on 2027-02-26: this one has the
      // words only, and we work out when they're said.
      form.set("model", "gpt-transcribe")
      form.set(
        "file",
        new File([new Uint8Array(audio)], "audio.wav", { type: "audio/wav" })
      )
      return {
        url: "https://api.openai.com/v1/audio/transcriptions",
        init: {
          method: "POST",
          headers: { authorization: `Bearer ${key}` },
          body: form,
        },
      }
    },
    read: (body) => ({ text: textReply.parse(body).text.trim(), words: null }),
  },
}

/**
 * The longest piece of sound to send a service: short enough for none to
 * drop parts of it, and shorter where we work out the words' times.
 */
export const maxPieceMs = (provider: AiProviderId) =>
  aiProviders[provider].subtitles === "words" ? 60_000 : 15_000

const attempts = 3
/** Services give up on a request after about a minute. */
const timeoutMs = 90_000

/** What's said in a WAV, on the workspace's key. Errors are user-safe. */
export async function transcribeAudio(
  audio: Uint8Array,
  {
    aiKey,
    signal,
    retryDelayMs = 2000,
  }: { aiKey: AiKey; signal?: AbortSignal; retryDelayMs?: number }
): Promise<Transcription> {
  const service = services[aiKey.provider]
  if (!service) {
    throw new AppError(
      "NO_API_KEY",
      `${aiProviders[aiKey.provider].name} can’t transcribe audio.`
    )
  }
  for (let attempt = 1; ; attempt++) {
    try {
      // A new request each time: a body can only be sent once.
      const { url, init } = service.request(audio, aiKey.key)
      const timeout = AbortSignal.timeout(timeoutMs)
      const response = await fetch(url, {
        ...init,
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      })
      if (!response.ok) {
        throw new APICallError({
          message: `${aiKey.provider} answered ${response.status}`,
          url,
          requestBodyValues: {},
          statusCode: response.status,
          responseBody: (await response.text()).slice(0, 2000),
        })
      }
      return service.read(await response.json())
    } catch (error) {
      signal?.throwIfAborted()
      if (attempt >= attempts || !isWorthRetrying(error)) {
        throw providerError(error, aiKey)
      }
      await new Promise((done) =>
        setTimeout(done, retryDelayMs * 4 ** (attempt - 1))
      )
    }
  }
}
