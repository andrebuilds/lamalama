import "server-only"

import { createAnthropic } from "@ai-sdk/anthropic"
import { createGoogle } from "@ai-sdk/google"
import { createOpenAI } from "@ai-sdk/openai"
import {
  APICallError,
  generateText,
  Output,
  RetryError,
  type LanguageModel,
} from "ai"
import { ZodError, type z } from "zod"

import { env } from "@/shared/config/env"
import { AppError } from "@/shared/lib/errors"

import { aiProviders, type AiKey, type AiProviderId } from "./providers"

/** The model behind the AI features, for each provider. */
function modelId(provider: AiProviderId) {
  // AI_TEXT_MODEL replaces the model of AI_TEXT_PROVIDER; the others run
  // on the one chosen in providers.ts.
  return provider === env.AI_TEXT_PROVIDER
    ? env.AI_TEXT_MODEL
    : aiProviders[provider].textModel
}

const connect: Record<
  AiProviderId,
  (apiKey: string, model: string) => LanguageModel
> = {
  anthropic: (apiKey, model) => createAnthropic({ apiKey })(model),
  openai: (apiKey, model) => createOpenAI({ apiKey })(model),
  google: (apiKey, model) => createGoogle({ apiKey })(model),
  // Speaks OpenAI's Chat Completions.
  openrouter: (apiKey, model) =>
    createOpenAI({
      name: "openrouter",
      baseURL: "https://openrouter.ai/api/v1",
      apiKey,
    }).chat(model),
}

/** ANTHROPIC_API_KEY, but only when AI_KEY_SOURCE=env (development/CI). */
export function envFallbackKey(): AiKey | undefined {
  return env.AI_KEY_SOURCE === "env" && env.ANTHROPIC_API_KEY
    ? { provider: "anthropic", key: env.ANTHROPIC_API_KEY }
    : undefined
}

/**
 * The text model of the workspace's provider, on its key (BYOK), else on
 * envFallbackKey().
 */
export function textModel(aiKey?: AiKey): LanguageModel {
  const used = aiKey ?? envFallbackKey()
  if (!used) {
    throw new AppError(
      "NO_API_KEY",
      "This workspace has no AI key yet. The owner can add one in Settings → AI keys."
    )
  }
  return connect[used.provider](used.key, modelId(used.provider))
}

/** The call the SDK gave up on, also when it's the last of its retries. */
function failedCall(error: unknown): APICallError | null {
  const last = RetryError.isInstance(error) ? error.lastError : error
  return APICallError.isInstance(last) ? last : null
}

const isRejectedKey = (call: APICallError) =>
  call.statusCode === 401 ||
  call.statusCode === 403 ||
  // Google answers a bad key with a plain 400.
  (call.statusCode === 400 && /api key not valid/i.test(readable(call)))

const isOutOfCredit = (call: APICallError) =>
  call.statusCode === 402 ||
  /insufficient_quota|credit balance|insufficient credits/i.test(readable(call))

const readable = (call: APICallError) =>
  `${call.message} ${call.responseBody ?? ""}`

/** Busy, unreachable or broken for a moment: not a key or a request it refuses. */
export function isWorthRetrying(error: unknown) {
  const call = failedCall(error)
  // Never answered: the network, or it took too long.
  if (!call) return !(error instanceof AppError) && !(error instanceof ZodError)
  return call.isRetryable && !isOutOfCredit(call)
}

/** What to tell people when the provider said no; the cause is for the log. */
export function providerError(error: unknown, aiKey?: AiKey): AppError {
  if (error instanceof AppError) return error
  const call = failedCall(error)
  const used = aiKey ?? envFallbackKey()
  const name = used ? aiProviders[used.provider].name : "The provider"
  if (call && isOutOfCredit(call)) {
    return new AppError(
      "PROVIDER_FAILED",
      `The ${name} account behind this workspace's key is out of credit. Top it up, or use another key in Settings → AI keys.`,
      { cause: error }
    )
  }
  if (call && isRejectedKey(call)) {
    return new AppError(
      "NO_API_KEY",
      `${name} rejected this workspace's key. The owner can update it in Settings → AI keys.`,
      { cause: error }
    )
  }
  return new AppError(
    "PROVIDER_FAILED",
    "Our AI couldn't finish that. Try again in a moment.",
    { cause: error }
  )
}

/**
 * Asks the text model for data matching `schema`. The SDK validates the
 * result against the schema; any provider or validation failure becomes a
 * user-safe error (a rejected key gets its own message, so the owner knows
 * to fix it in settings).
 */
export async function generateStructured<T>(input: {
  schema: z.ZodType<T>
  system: string
  prompt: string
  /** Pictures sent with the prompt (e.g. a video frame), for vision. */
  images?: { data: Uint8Array; mediaType: "image/jpeg" | "image/png" }[]
  /** The workspace's key, and its provider (BYOK). */
  aiKey?: AiKey
  /** For tests: overrides the configured model. */
  model?: LanguageModel
}): Promise<T> {
  try {
    const { output } = await generateText({
      model: input.model ?? textModel(input.aiKey),
      output: Output.object({ schema: input.schema }),
      system: input.system,
      ...(input.images?.length
        ? {
            messages: [
              {
                role: "user" as const,
                content: [
                  { type: "text" as const, text: input.prompt },
                  // "file" parts (AI SDK 7 deprecated "image" parts).
                  ...input.images.map((image) => ({
                    type: "file" as const,
                    data: image.data,
                    mediaType: image.mediaType,
                  })),
                ],
              },
            ],
          }
        : { prompt: input.prompt }),
      maxRetries: 2,
    })
    return output
  } catch (error) {
    throw providerError(error, input.aiKey)
  }
}
