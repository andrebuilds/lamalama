import { describe, expect, it } from "vitest"

import { csvCell, toCsv } from "../lib/csv"

describe("csvCell", () => {
  it("quotes every cell and doubles inner quotes", () => {
    expect(csvCell("Ada")).toBe('"Ada"')
    expect(csvCell('Say "hi", then go')).toBe('"Say ""hi"", then go"')
  })

  it("writes empty cells for null and undefined, ISO for dates", () => {
    expect(csvCell(null)).toBe('""')
    expect(csvCell(undefined)).toBe('""')
    expect(csvCell(new Date("2026-10-25T12:00:00Z"))).toBe(
      '"2026-10-25T12:00:00.000Z"'
    )
  })

  it.each(["=SUM(A1:A2)", "+1", "-1", "@cmd", "\tx", "\rx"])(
    "defuses a formula-like cell: %j",
    (value) => {
      expect(csvCell(value)).toBe(`"'${value}"`)
    }
  )
})

describe("toCsv", () => {
  it("joins rows with CRLF and ends with one", () => {
    expect(
      toCsv([
        ["a", "b"],
        [1, null],
      ])
    ).toBe('"a","b"\r\n"1",""\r\n')
  })
})
