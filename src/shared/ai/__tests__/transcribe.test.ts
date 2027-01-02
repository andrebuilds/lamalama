import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { fillPlaceholderEnv } from "@/shared/testing/placeholder-env"

beforeAll(fillPlaceholderEnv)
afterEach(() => vi.unstubAllGlobals())

const audio = new Uint8Array([1, 2, 3])
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })

async function transcribe(
  provider: "google" | "openai" | "openrouter" | "anthropic",
  ...replies: Response[]
) {
  const fetchMock = vi.fn<typeof fetch>()
  for (const reply of replies) fetchMock.mockResolvedValueOnce(reply)
  vi.stubGlobal("fetch", fetchMock)
  const { transcribeAudio } = await import("../transcribe")
  const result = transcribeAudio(audio, {
    aiKey: { provider, key: "the-key" },
    retryDelayMs: 0,
  })
  return { fetchMock, result }
}

describe("transcribeAudio", () => {
  it("asks Google for each word's time", async () => {
    const { fetchMock, result } = await transcribe(
      "google",
      json({
        candidates: [
          {
            content: {
              parts: [
                {
                  audioTranscription: {
                    words: [
                      {
                        word: "Hello",
                        startOffset: "0.100s",
                        endOffset: "0.400s",
                      },
                      { word: "world.", startOffset: "1s", endOffset: "1.25s" },
                    ],
                  },
                },
              ],
            },
          },
        ],
      })
    )
    expect(await result).toEqual({
      text: "Hello world.",
      words: [
        { text: "Hello", startMs: 100, endMs: 400 },
        { text: "world.", startMs: 1000, endMs: 1250 },
      ],
    })
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-transcribe:generateContent"
    )
    expect(new Headers(init!.headers).get("x-goog-api-key")).toBe("the-key")
    expect(JSON.parse(init!.body as string)).toEqual({
      contents: [
        {
          parts: [{ inlineData: { mimeType: "audio/wav", data: "AQID" } }],
        },
      ],
      generationConfig: { audioTranscriptionConfig: { wordTimestamp: true } },
    })
  })

  it("asks OpenRouter for each word's time", async () => {
    const { fetchMock, result } = await transcribe(
      "openrouter",
      json({
        text: "Ciao a tutti",
        words: [
          { word: " Ciao", start: 0.1, end: 0.32 },
          { word: "a", start: 0.4, end: 0.4 },
          { word: " ", start: 0.4, end: 0.5 },
          { word: "tutti", start: 0.5, end: 0.9 },
        ],
      })
    )
    expect(await result).toEqual({
      text: "Ciao a tutti",
      words: [
        { text: "Ciao", startMs: 100, endMs: 320 },
        // A word always takes some time.
        { text: "a", startMs: 400, endMs: 401 },
        { text: "tutti", startMs: 500, endMs: 900 },
      ],
    })
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("https://openrouter.ai/api/v1/audio/transcriptions")
    expect(JSON.parse(init!.body as string)).toEqual({
      model: "elevenlabs/scribe-v2",
      input_audio: { data: "AQID", format: "wav" },
      response_format: "verbose_json",
      timestamp_granularities: ["word"],
    })
  })

  it("gets the text alone from OpenAI", async () => {
    const { fetchMock, result } = await transcribe(
      "openai",
      json({ text: " Hello world. " })
    )
    expect(await result).toEqual({ text: "Hello world.", words: null })
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("https://api.openai.com/v1/audio/transcriptions")
    expect(new Headers(init!.headers).get("authorization")).toBe(
      "Bearer the-key"
    )
    const form = init!.body as FormData
    expect(form.get("model")).toBe("gpt-transcribe")
    expect((form.get("file") as File).name).toBe("audio.wav")
  })

  it("keeps the text when the words' times are missing or make no sense", async () => {
    const plain = await transcribe("openrouter", json({ text: "Hello there" }))
    expect(await plain.result).toEqual({ text: "Hello there", words: null })
    const google = await transcribe(
      "google",
      json({
        candidates: [{ content: { parts: [{ text: "Hello there" }] } }],
      })
    )
    expect(await google.result).toEqual({ text: "Hello there", words: null })
    const odd = await transcribe(
      "openrouter",
      json({ text: "Hi", words: [{ word: "Hi", start: "soon" }] })
    )
    expect(await odd.result).toEqual({ text: "Hi", words: null })
  })

  it("has nothing to say when nobody speaks", async () => {
    const { result } = await transcribe("google", json({ candidates: [] }))
    expect(await result).toEqual({ text: "", words: null })
  })

  it("tries again when the service is busy, not when it says no", async () => {
    const busy = await transcribe(
      "openai",
      json({ error: { message: "busy" } }, 503),
      json({ text: "Hi" })
    )
    expect(await busy.result).toEqual({ text: "Hi", words: null })
    expect(busy.fetchMock).toHaveBeenCalledTimes(2)

    const rejected = await transcribe("openai", json({ error: {} }, 401))
    await expect(rejected.result).rejects.toMatchObject({
      code: "NO_API_KEY",
      message: expect.stringMatching(/^OpenAI rejected this workspace's key/),
    })
    expect(rejected.fetchMock).toHaveBeenCalledTimes(1)

    const empty = await transcribe(
      "openai",
      json({ error: { code: "insufficient_quota" } }, 429)
    )
    await expect(empty.result).rejects.toMatchObject({
      message: expect.stringMatching(/out of credit/),
    })
    expect(empty.fetchMock).toHaveBeenCalledTimes(1)
  })

  it("says so when the key's service can't transcribe", async () => {
    const { result, fetchMock } = await transcribe("anthropic")
    await expect(result).rejects.toMatchObject({ code: "NO_API_KEY" })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
