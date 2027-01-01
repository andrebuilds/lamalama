import { z } from "zod"

import {
  aiProviderIds,
  detectProvider,
  providerNames,
} from "@/shared/ai/providers"

export const apiKeyMaxLength = 300

/** A pasted key, with whose it is worked out from its shape. */
export const saveApiKeySchema = z.object({
  apiKey: z
    .string()
    .trim()
    .max(apiKeyMaxLength, "That looks too long to be a key.")
    .refine(
      (key) => detectProvider(key) !== null,
      `We don’t recognise this key. It should come from ${providerNames}.`
    )
    .min(20, "That looks too short to be a full key.")
    .transform((key) => ({ key, provider: detectProvider(key)! })),
})

export const aiProviderSchema = z.enum(aiProviderIds)
