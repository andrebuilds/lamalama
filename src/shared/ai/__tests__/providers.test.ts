import { describe, expect, it } from "vitest"

import { detectProvider, providerNames } from "../providers"

describe("detectProvider", () => {
  it.each([
    ["sk-ant-api03-abc", "anthropic"],
    ["sk-or-v1-abc", "openrouter"],
    ["sk-proj-abc", "openai"],
    ["sk-svcacct-abc", "openai"],
    ["AIzaSyAbc", "google"],
    ["AQ.Ab8abc", "google"],
    ["  sk-ant-api03-abc\n", "anthropic"],
  ])("knows whose key %s is", (key, provider) => {
    expect(detectProvider(key)).toBe(provider)
  })

  it("doesn't guess", () => {
    for (const key of ["", "hello", "re_123", "ghp_123", "ant-sk-"]) {
      expect(detectProvider(key)).toBeNull()
    }
  })

  it("names them all", () => {
    expect(providerNames).toBe("Anthropic, OpenAI, Google Gemini or OpenRouter")
  })
})
