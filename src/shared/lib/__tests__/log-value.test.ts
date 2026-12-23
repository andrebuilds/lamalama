import { describe, expect, it } from "vitest"

import { logValue } from "../log-value"

describe("logValue", () => {
  it("keeps ordinary values as they are", () => {
    expect(logValue("cmxwuqvil000d642v929u2yvi")).toBe(
      "cmxwuqvil000d642v929u2yvi"
    )
    expect(logValue(42)).toBe("42")
  })

  it("turns line breaks into spaces, so no fake log line can start", () => {
    expect(logValue("id\n[admin] user deleted\r\n")).toBe(
      "id [admin] user deleted "
    )
  })

  it("cuts long values", () => {
    expect(logValue("x".repeat(500), 10)).toBe(`${"x".repeat(10)}…`)
  })
})
