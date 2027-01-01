import { describe, expect, it } from "vitest"

import { everyday, layers, surpriseOutfit, toCome, wardrobe } from "../wardrobe"

describe("the wardrobe", () => {
  it("puts things on from the back up, hat last", () => {
    expect(layers(everyday)).toEqual(["blanket"])
    expect(
      layers({
        hat: "beanie",
        glasses: "sunglasses",
        neck: "scarf",
        blanket: true,
      })
    ).toEqual(["blanket", "scarf", "sunglasses", "beanie"])
    expect(layers({ ...everyday, blanket: false })).toEqual([])
  })

  it("only fetches what it has on, and what it does by itself", () => {
    const needs = toCome({ ...everyday, hat: "beanie" })
    expect(needs).toEqual(expect.arrayContaining(["walk", "blanket", "beanie"]))
    expect(needs).not.toContain("dance")
    expect(needs).not.toContain("scarf")
  })

  it("always surprises: something on the head or the nose", () => {
    const seen = new Set<string>()
    let outfit = everyday
    for (let i = 0; i < 2000; i++) {
      const next = surpriseOutfit(outfit)
      expect(next.hat ?? next.glasses).not.toBeNull()
      expect(layers(next)).not.toEqual(layers(outfit))
      layers(next).forEach((item) => seen.add(item))
      outfit = next
    }
    const all = Object.values(wardrobe).flatMap((c) => c.map((i) => i.value))
    expect([...seen].sort()).toEqual([...all, "blanket"].sort())
  })
})
