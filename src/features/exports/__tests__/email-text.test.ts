import { describe, expect, it } from "vitest"

import { exportDetails, subjectName } from "../lib/email-text"

describe("subjectName", () => {
  it("keeps the subject on one short line", () => {
    expect(subjectName("  Launch\r\n video ")).toBe("Launch video")
    expect(subjectName("x".repeat(200))).toHaveLength(80)
    expect(subjectName("   ")).toBe("Your video")
  })
})

describe("exportDetails", () => {
  it("shows the shape, length and size", () => {
    expect(
      exportDetails({ shape: "16:9", durationMs: 65_400, sizeBytes: 10896434 })
    ).toBe("16:9 · 1:05 · 10.4 MB")
  })

  it("leaves out what isn't known", () => {
    expect(
      exportDetails({ shape: "9:16", durationMs: null, sizeBytes: null })
    ).toBe("9:16")
  })
})
