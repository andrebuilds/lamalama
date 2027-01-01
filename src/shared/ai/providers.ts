/**
 * The AI services a workspace can bring a key for, and what each one
 * unlocks. No secrets and nothing server-only: the settings form shows it.
 */
export const aiProviderIds = [
  "anthropic",
  "openai",
  "google",
  "openrouter",
] as const
export type AiProviderId = (typeof aiProviderIds)[number]

/** A workspace's key, and whose it is. */
export type AiKey = { provider: AiProviderId; key: string }

/** Nicest to worst: every word's time, times worked out from the pauses, none. */
export type SubtitleSupport = "words" | "phrases" | null

type AiProvider = {
  /** The name people know the service by. */
  name: string
  /** Where keys are made, and what that page is called. */
  keysUrl: string
  console: string
  /** How its keys start, for the masked key in settings. */
  prefix: string
  /**
   * The model behind every AI feature: it reads images and answers with
   * structured data. Mid-priced, about the same for each service.
   */
  textModel: string
  subtitles: SubtitleSupport
}

export const aiProviders: Record<AiProviderId, AiProvider> = {
  anthropic: {
    name: "Anthropic",
    keysUrl: "https://console.anthropic.com/settings/keys",
    console: "Anthropic console",
    prefix: "sk-ant-",
    textModel: "claude-sonnet-5-6",
    subtitles: null,
  },
  openai: {
    name: "OpenAI",
    keysUrl: "https://platform.openai.com/api-keys",
    console: "OpenAI platform",
    prefix: "sk-",
    textModel: "gpt-6.2-sol",
    subtitles: "phrases",
  },
  google: {
    name: "Google Gemini",
    keysUrl: "https://aistudio.google.com/apikey",
    console: "Google AI Studio",
    prefix: "AIza",
    textModel: "gemini-3.8-flash",
    subtitles: "words",
  },
  openrouter: {
    name: "OpenRouter",
    keysUrl: "https://openrouter.ai/settings/keys",
    console: "OpenRouter settings",
    prefix: "sk-or-",
    textModel: "anthropic/claude-sonnet-5.6",
    subtitles: "words",
  },
}

export const isAiProviderId = (value: string): value is AiProviderId =>
  (aiProviderIds as readonly string[]).includes(value)

/** Whose key this is, from its shape; null when it's none we know. */
export function detectProvider(key: string): AiProviderId | null {
  const k = key.trim()
  if (k.startsWith("sk-ant-")) return "anthropic"
  if (k.startsWith("sk-or-")) return "openrouter"
  // "AIza…", and the "AQ.…" keys AI Studio issues since 2026.
  if (k.startsWith("AIza") || k.startsWith("AQ.")) return "google"
  if (k.startsWith("sk-")) return "openai"
  return null
}

/** "Anthropic, OpenAI, Google Gemini or OpenRouter" */
export const providerNames = aiProviderIds
  .map((id) => aiProviders[id].name)
  .join(", ")
  .replace(/, ([^,]+)$/, " or $1")
