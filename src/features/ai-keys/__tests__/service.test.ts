import { randomUUID } from "node:crypto"

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { saveApiKeySchema } from "../schema"

// Plainly made up, so the secret scanners stay quiet.
const keys = {
  anthropic: "sk-ant-fake-key-for-tests-1111",
  openai: "sk-fake-key-for-the-tests-2222",
  google: "AIza-fake-key-for-tests-3333",
  openrouter: "sk-or-fake-key-for-tests-4444",
} as const

describe("a pasted key", () => {
  it.each(Object.entries(keys))("is %s's", (provider, key) => {
    expect(saveApiKeySchema.parse({ apiKey: ` ${key}\n` }).apiKey).toEqual({
      provider,
      key,
    })
  })

  it("is refused when it's nobody's, or cut short", () => {
    for (const apiKey of ["", "re_1234567890123456789012", "sk-ant-short"]) {
      expect(saveApiKeySchema.safeParse({ apiKey }).success).toBe(false)
    }
  })
})

describe.runIf(Boolean(process.env.DATABASE_URL))("workspace keys", () => {
  let db: typeof import("@/shared/db").db
  let service: typeof import("../service")
  let workspaceId: string
  const ids: string[] = []
  const answer = vi.fn()

  beforeAll(async () => {
    ;({ db } = await import("@/shared/db"))
    service = await import("../service")
  })
  beforeEach(async () => {
    const { id } = await db.workspace.create({
      data: { name: `test-${randomUUID()}` },
    })
    workspaceId = id
    ids.push(id)
    answer.mockReset().mockImplementation(async () => new Response("{}"))
    vi.stubGlobal("fetch", answer)
  })
  afterEach(() => vi.unstubAllGlobals())
  afterAll(() => db.workspace.deleteMany({ where: { id: { in: ids } } }))

  const save = (provider: keyof typeof keys, key: string = keys[provider]) =>
    service.saveWorkspaceKey(workspaceId, { provider, key })

  it.each([
    ["anthropic", "https://api.anthropic.com/"],
    ["openai", "https://api.openai.com/"],
    ["google", "https://generativelanguage.googleapis.com/"],
    ["openrouter", "https://openrouter.ai/"],
  ] as const)("checks a key with %s, then uses it", async (provider, host) => {
    await save(provider)
    const [url, init] = answer.mock.calls[0]!
    expect(url).toMatch(new RegExp(`^${host}`))
    // In a header, never in the address (addresses end up in logs).
    expect(url).not.toContain(keys[provider])
    expect(JSON.stringify(init.headers)).toContain(keys[provider])
    expect(await service.getWorkspaceAiKey(workspaceId)).toEqual({
      provider,
      key: keys[provider],
    })
  })

  it("saves nothing when the provider says no", async () => {
    for (const [provider, status] of [
      ["anthropic", 401],
      ["openai", 401],
      ["google", 400],
      ["openrouter", 401],
    ] as const) {
      answer.mockImplementation(async () => new Response("{}", { status }))
      await expect(save(provider)).rejects.toMatchObject({ code: "VALIDATION" })
    }
    answer.mockRejectedValue(new Error("offline"))
    await expect(save("openai")).rejects.toMatchObject({
      code: "PROVIDER_FAILED",
    })
    expect(await service.hasSavedKey(workspaceId)).toBe(false)
  })

  it("uses the first key until another is chosen", async () => {
    await save("anthropic")
    await save("google")
    expect(await service.listKeys(workspaceId)).toEqual([
      { provider: "anthropic", hint: "1111", isMain: true },
      { provider: "google", hint: "3333", isMain: false },
    ])
    await service.setMainProvider(workspaceId, "google")
    expect((await service.getWorkspaceAiKey(workspaceId))?.provider).toBe(
      "google"
    )
    // Replacing a key keeps its place.
    await save("google", "AIza-fake-key-for-tests-9999")
    expect(await service.listKeys(workspaceId)).toMatchObject([
      { provider: "anthropic", isMain: false },
      { provider: "google", hint: "9999", isMain: true },
    ])
  })

  it("falls back to another key when the chosen one is removed", async () => {
    await save("anthropic")
    await save("openai")
    await service.setMainProvider(workspaceId, "openai")
    await service.removeWorkspaceKey(workspaceId, "openai")
    expect((await service.getWorkspaceAiKey(workspaceId))?.provider).toBe(
      "anthropic"
    )
    await service.removeWorkspaceKey(workspaceId, "anthropic")
    expect(await service.getWorkspaceAiKey(workspaceId)).toBeUndefined()
  })

  it("makes subtitles with the main key, or the first that can", async () => {
    expect(await service.getSubtitleProvider(workspaceId)).toBeNull()
    await save("anthropic")
    expect(await service.getSubtitleProvider(workspaceId)).toBeNull()
    await save("openai")
    await save("google")
    // Anthropic runs the editing, and can't transcribe.
    expect(await service.getSubtitleKey(workspaceId)).toEqual({
      provider: "openai",
      key: keys.openai,
    })
    await service.setMainProvider(workspaceId, "google")
    expect(await service.getSubtitleProvider(workspaceId)).toBe("google")
  })

  it("can't choose a key it doesn't have", async () => {
    await save("anthropic")
    await expect(
      service.setMainProvider(workspaceId, "openai")
    ).rejects.toMatchObject({ code: "NOT_FOUND" })
  })
})
