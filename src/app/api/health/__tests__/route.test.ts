import { describe, expect, it, vi } from "vitest"

// Railway calls /api/health every 30 seconds, for as long as the app runs.
// If it ever loads the database client again, Neon never suspends and bills
// compute around the clock (it happened from 18 to 26 December 2026).
vi.mock("@/shared/db", () => {
  throw new Error("/api/health must not load the database client")
})

describe("/api/health", () => {
  it("answers ok without touching the database", async () => {
    const { GET } = await import("../route")
    const response = GET()
    expect(response.status).toBe(200)
    expect(response.headers.get("Cache-Control")).toBe("no-store")
    expect(await response.json()).toEqual({ status: "ok" })
  })
})
