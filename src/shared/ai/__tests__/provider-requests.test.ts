import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { z } from "zod"

import { fillPlaceholderEnv } from "@/shared/testing/placeholder-env"

import { aiProviderIds, aiProviders, type AiProviderId } from "../providers"

const answer = '{"tagline":"Ads from your app"}'
const chat = {
  id: "1",
  created: 1,
  choices: [
    {
      index: 0,
      finish_reason: "stop",
      message: { role: "assistant", content: answer },
    },
  ],
  usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
}

/** What each service answers, in its own format, and where it's asked. */
const services: Record<
  AiProviderId,
  { url: RegExp; header: [string, string]; reply: unknown }
> = {
  anthropic: {
    url: /^https:\/\/api\.anthropic\.com\/v1\/messages/,
    header: ["x-api-key", "the-key"],
    reply: {
      id: "1",
      type: "message",
      role: "assistant",
      model: "m",
      content: [{ type: "text", text: answer }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 1, output_tokens: 1 },
    },
  },
  openai: {
    url: /^https:\/\/api\.openai\.com\/v1\/responses/,
    header: ["authorization", "Bearer the-key"],
    reply: {
      id: "1",
      created_at: 1,
      model: "m",
      output: [
        {
          type: "message",
          role: "assistant",
          id: "m1",
          content: [{ type: "output_text", text: answer, annotations: [] }],
        },
      ],
      usage: { input_tokens: 1, output_tokens: 1 },
    },
  },
  google: {
    url: /^https:\/\/generativelanguage\.googleapis\.com\/.*:generateContent/,
    header: ["x-goog-api-key", "the-key"],
    reply: {
      candidates: [
        {
          content: { role: "model", parts: [{ text: answer }] },
          finishReason: "STOP",
        },
      ],
      usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1 },
    },
  },
  openrouter: {
    url: /^https:\/\/openrouter\.ai\/api\/v1\/chat\/completions/,
    header: ["authorization", "Bearer the-key"],
    reply: chat,
  },
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })

describe("asking each provider", () => {
  let generateStructured: typeof import("../text").generateStructured

  beforeAll(async () => {
    fillPlaceholderEnv()
    ;({ generateStructured } = await import("../text"))
  })
  afterEach(() => vi.unstubAllGlobals())

  const ask = (provider: AiProviderId) =>
    generateStructured({
      schema: z.object({ tagline: z.string() }),
      system: "Be brief.",
      prompt: "Describe it.",
      images: [{ data: new Uint8Array([1, 2, 3]), mediaType: "image/jpeg" }],
      aiKey: { provider, key: "the-key" },
    })

  it.each(aiProviderIds)(
    "%s gets the picture, the schema, its model and its key",
    async (provider) => {
      const { url, header, reply } = services[provider]
      const fetch = vi.fn(
        async (_url: string | URL | Request, _init?: RequestInit) => json(reply)
      )
      vi.stubGlobal("fetch", fetch)

      await expect(ask(provider)).resolves.toEqual({
        tagline: "Ads from your app",
      })

      const [asked, init] = fetch.mock.calls[0]!
      expect(String(asked)).toMatch(url)
      expect(new Headers(init!.headers).get(header[0])).toBe(header[1])
      const body = String(init!.body)
      expect(body).toContain("tagline")
      expect(body).toContain("Describe it.")
      expect(body).toContain("Be brief.")
      expect(body).toContain("AQID") // the picture, in base64
      // AI_TEXT_MODEL replaces Anthropic's model.
      const model =
        provider === "anthropic"
          ? process.env.AI_TEXT_MODEL!
          : aiProviders[provider].textModel
      expect(`${String(asked)} ${body}`).toContain(model)
    }
  )

  it.each(aiProviderIds)(
    "says so when %s rejects the key",
    async (provider) => {
      vi.stubGlobal("fetch", async () =>
        provider === "google"
          ? json(
              {
                error: {
                  code: 400,
                  message: "API key not valid. Please pass a valid API key.",
                  status: "INVALID_ARGUMENT",
                },
              },
              400
            )
          : json({ error: { message: "invalid key", type: "auth" } }, 401)
      )
      await expect(ask(provider)).rejects.toMatchObject({
        code: "NO_API_KEY",
        message: expect.stringContaining(aiProviders[provider].name),
      })
    }
  )

  it.each([
    [
      "anthropic",
      400,
      {
        type: "error",
        error: {
          type: "invalid_request_error",
          message: "Your credit balance is too low",
        },
      },
    ],
    [
      "openai",
      429,
      {
        error: {
          message: "You exceeded your current quota",
          type: "insufficient_quota",
          code: "insufficient_quota",
        },
      },
    ],
    [
      "openrouter",
      402,
      { error: { message: "Insufficient credits", code: 402 } },
    ],
  ] as const)(
    "says so when the %s account is out of credit",
    async (provider, status, body) => {
      vi.stubGlobal("fetch", async () => json(body, status))
      await expect(ask(provider)).rejects.toMatchObject({
        code: "PROVIDER_FAILED",
        message: expect.stringContaining("credit"),
      })
    },
    20_000
  )
})
