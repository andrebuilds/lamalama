import "server-only"

import { envFallbackKey, type AiKey } from "@/shared/ai"
import {
  aiProviders,
  isAiProviderId,
  type AiProviderId,
} from "@/shared/ai/providers"
import { db } from "@/shared/db"
import { AppError } from "@/shared/lib/errors"
import { decryptSecret, encryptSecret } from "@/shared/lib/secrets"

/**
 * BYOK: each workspace brings its own provider keys, one per provider,
 * encrypted at rest (workspace_secrets). One of them is the main one: it
 * runs the AI features. ANTHROPIC_API_KEY in env is a development/CI
 * fallback only, used when AI_KEY_SOURCE=env.
 */

/**
 * Set when /welcome was shown and skipped; the layout stops redirecting.
 * Holds the user's id: the browser may be shared by several accounts.
 */
export const BYOK_WELCOME_COOKIE = "byok_welcome_seen"

/** A call that's free on every provider and needs a working key. */
const keyCheck: Record<
  AiProviderId,
  (key: string) => { url: string; headers: Record<string, string> }
> = {
  anthropic: (key) => ({
    url: "https://api.anthropic.com/v1/models?limit=1",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
  }),
  openai: (key) => ({
    url: "https://api.openai.com/v1/models",
    headers: { authorization: `Bearer ${key}` },
  }),
  google: (key) => ({
    url: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1",
    headers: { "x-goog-api-key": key },
  }),
  openrouter: (key) => ({
    url: "https://openrouter.ai/api/v1/key",
    headers: { authorization: `Bearer ${key}` },
  }),
}

/** Live check before saving: catches typos, revoked and disabled keys. */
async function assertKeyWorks({ provider, key }: AiKey): Promise<void> {
  const { name, console: page } = aiProviders[provider]
  const { url, headers } = keyCheck[provider](key)
  let response: Response
  try {
    response = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(10_000),
    })
  } catch (error) {
    throw new AppError(
      "PROVIDER_FAILED",
      `We couldn’t reach ${name} to check the key. Try again in a moment.`,
      { cause: error }
    )
  }
  // Google answers a bad key with 400.
  if ([400, 401, 403].includes(response.status)) {
    throw new AppError("VALIDATION", `${name} rejected this key.`, {
      fieldErrors: {
        apiKey: [
          `${name} rejected this key. Copy it again from the ${page}.`.replace(
            "the Google AI Studio",
            "Google AI Studio"
          ),
        ],
      },
    })
  }
  if (!response.ok) {
    throw new AppError(
      "PROVIDER_FAILED",
      `${name} answered with an error while checking the key. Try again in a moment.`
    )
  }
}

/** Validates the key live, then stores it encrypted, over that provider's. */
export async function saveWorkspaceKey(
  workspaceId: string,
  { provider, key }: AiKey
) {
  await assertKeyWorks({ provider, key })
  const data = { encrypted: encryptSecret(key), hint: key.slice(-4) }
  const { hint } = await db.workspaceSecret.upsert({
    where: { workspaceId_provider: { workspaceId, provider } },
    update: data,
    create: { workspaceId, provider, ...data },
    select: { hint: true },
  })
  return { provider, hint }
}

export async function removeWorkspaceKey(
  workspaceId: string,
  provider: AiProviderId
): Promise<void> {
  await db.workspaceSecret.deleteMany({ where: { workspaceId, provider } })
}

/** Which key runs the AI features. Only one the workspace has. */
export async function setMainProvider(
  workspaceId: string,
  provider: AiProviderId
): Promise<void> {
  const { count } = await db.workspace.updateMany({
    where: { id: workspaceId, secrets: { some: { provider } } },
    data: { aiProvider: provider },
  })
  if (count === 0) {
    throw new AppError(
      "NOT_FOUND",
      `This workspace has no ${aiProviders[provider].name} key. Add it first.`
    )
  }
}

async function findKeys(workspaceId: string) {
  const workspace = await db.workspace.findUnique({
    where: { id: workspaceId },
    select: {
      aiProvider: true,
      secrets: {
        orderBy: { createdAt: "asc" },
        select: { provider: true, hint: true, encrypted: true },
      },
    },
  })
  const keys = (workspace?.secrets ?? []).flatMap(({ provider, ...rest }) =>
    isAiProviderId(provider) ? [{ provider, ...rest }] : []
  )
  const main =
    keys.find((key) => key.provider === workspace?.aiProvider) ?? keys[0]
  return { keys, main }
}

export type SavedKey = { provider: AiProviderId; hint: string; isMain: boolean }

/** For settings: what's saved, oldest first. Never the keys themselves. */
export async function listKeys(workspaceId: string): Promise<SavedKey[]> {
  const { keys, main } = await findKeys(workspaceId)
  return keys.map(({ provider, hint }) => ({
    provider,
    hint,
    isMain: provider === main?.provider,
  }))
}

/**
 * The decrypted main key for AI calls, or undefined when the workspace has
 * none (textModel then falls back to the dev env key, or fails with
 * NO_API_KEY).
 */
export async function getWorkspaceAiKey(
  workspaceId: string
): Promise<AiKey | undefined> {
  const { main } = await findKeys(workspaceId)
  return main && { provider: main.provider, key: decryptSecret(main.encrypted) }
}

/** The main key if its service can transcribe, else the first that can. */
async function findSubtitleKey(workspaceId: string) {
  const { keys, main } = await findKeys(workspaceId)
  return [...(main ? [main] : []), ...keys].find(
    ({ provider }) => aiProviders[provider].subtitles
  )
}

/** Whose key makes subtitles here, or null if none can. For the editor. */
export async function getSubtitleProvider(
  workspaceId: string
): Promise<AiProviderId | null> {
  return (await findSubtitleKey(workspaceId))?.provider ?? null
}

/** The decrypted key that makes subtitles. */
export async function getSubtitleKey(
  workspaceId: string
): Promise<AiKey | undefined> {
  const found = await findSubtitleKey(workspaceId)
  return (
    found && { provider: found.provider, key: decryptSecret(found.encrypted) }
  )
}

/** Soft gate: can this workspace run AI right now? */
export async function hasAiKey(workspaceId: string): Promise<boolean> {
  return Boolean(envFallbackKey()) || (await hasSavedKey(workspaceId))
}

export async function hasSavedKey(workspaceId: string): Promise<boolean> {
  return (await db.workspaceSecret.count({ where: { workspaceId } })) > 0
}
