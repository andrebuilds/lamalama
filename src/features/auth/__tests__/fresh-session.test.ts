import { describe, expect, it } from "vitest"

import { isFreshSession } from "../lib/fresh-session"

describe("isFreshSession", () => {
  const now = new Date("2026-12-18T12:00:00Z")
  const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000)

  it("accepts a sign-in from the last 15 minutes", () => {
    expect(isFreshSession({ createdAt: minutesAgo(1) }, now)).toBe(true)
    expect(isFreshSession({ createdAt: minutesAgo(15) }, now)).toBe(true)
  })

  it("rejects an older sign-in", () => {
    expect(isFreshSession({ createdAt: minutesAgo(16) }, now)).toBe(false)
    expect(isFreshSession({ createdAt: minutesAgo(60 * 24) }, now)).toBe(false)
  })

  it("reads dates serialized as strings (cookie cache)", () => {
    expect(
      isFreshSession({ createdAt: minutesAgo(5).toISOString() }, now)
    ).toBe(true)
  })
})
