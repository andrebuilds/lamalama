import { describe, expect, it } from "vitest"

import type { Transition } from "@/shared/motion"

import { partVolume } from "../compositions/FootageStage"

const blur: Transition = { kind: "blur", durationMs: 1000, direction: "left" }
const part = {
  outStartMs: 0,
  outEndMs: 10_000,
  enter: blur,
  exit: blur,
}

describe("partVolume", () => {
  it("fades in, plays at full volume, fades out", () => {
    expect(partVolume(part, 0)).toBe(0)
    expect(partVolume(part, 500)).toBeCloseTo(0.5)
    expect(partVolume(part, 5000)).toBe(1)
    expect(partVolume(part, 9500)).toBeCloseTo(0.5)
    expect(partVolume(part, 10_000)).toBe(0)
  })

  it("is full from the first moment without transitions", () => {
    const alone = { ...part, enter: null, exit: null }
    expect(partVolume(alone, 0)).toBe(1)
    expect(partVolume(alone, 9999)).toBe(1)
  })
})
