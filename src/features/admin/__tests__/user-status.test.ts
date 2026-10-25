import { describe, expect, it } from "vitest"

import { userStatus } from "../lib/user-status"

const now = new Date("2026-10-25T12:00:00Z")
const daysAgo = (days: number) =>
  new Date(now.getTime() - days * 24 * 60 * 60 * 1000)

describe("userStatus", () => {
  it("is active when seen within 30 days", () => {
    expect(userStatus({ banned: false, lastActiveAt: daysAgo(3) }, now)).toBe(
      "active"
    )
    expect(userStatus({ banned: false, lastActiveAt: daysAgo(30) }, now)).toBe(
      "active"
    )
  })

  it("is inactive when last seen longer ago, or never", () => {
    expect(userStatus({ banned: false, lastActiveAt: daysAgo(31) }, now)).toBe(
      "inactive"
    )
    expect(userStatus({ banned: false, lastActiveAt: null }, now)).toBe(
      "inactive"
    )
  })

  it("puts deactivated above everything else", () => {
    expect(userStatus({ banned: true, lastActiveAt: daysAgo(1) }, now)).toBe(
      "deactivated"
    )
  })
})
