import { afterEach, describe, expect, it, vi } from "vitest"

import {
  levelFrom,
  micConstraints,
  micProblem,
  readMicChoice,
  saveMicChoice,
} from "../lib/microphone"
import { pickRecordingType } from "../lib/recorder"

afterEach(() => vi.unstubAllGlobals())

describe("the remembered microphone", () => {
  const stubStorage = () => {
    const items = new Map<string, string>()
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
      removeItem: (key: string) => void items.delete(key),
    })
    return items
  }

  it("is off until someone turns it on", () => {
    stubStorage()
    expect(readMicChoice()).toBe("off")
  })

  it("comes back next time, and leaves nothing behind when off", () => {
    const items = stubStorage()
    saveMicChoice("abc")
    expect(readMicChoice()).toBe("abc")
    saveMicChoice("off")
    expect(readMicChoice()).toBe("off")
    expect(items.size).toBe(0)
  })

  it("is off when the browser blocks storage", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked")
      },
      setItem: () => {
        throw new Error("blocked")
      },
    })
    expect(() => saveMicChoice("abc")).not.toThrow()
    expect(readMicChoice()).toBe("off")
  })
})

describe("micConstraints", () => {
  it("prefers the chosen microphone but takes another if it's gone", () => {
    expect(micConstraints("abc")).toMatchObject({ deviceId: { ideal: "abc" } })
    expect(micConstraints("default")).not.toHaveProperty("deviceId")
  })
})

describe("micProblem", () => {
  it.each([
    ["NotAllowedError", "blocked"],
    ["NotFoundError", "find a microphone"],
    ["NotReadableError", "Another app"],
    ["AbortError", "start your microphone"],
  ])("explains %s", (name, words) => {
    expect(micProblem(new DOMException("x", name))).toContain(words)
  })
})

describe("levelFrom", () => {
  const tone = (amplitude: number) =>
    Float32Array.from({ length: 2048 }, (_, i) => amplitude * Math.sin(i / 5))

  it("is empty for silence and a microphone's hiss, full when loud", () => {
    expect(levelFrom(new Float32Array(2048))).toBe(0)
    expect(levelFrom(tone(0.002))).toBe(0)
    expect(levelFrom(tone(0.9))).toBe(1)
  })

  it("shows ordinary speech well inside the bar", () => {
    const level = levelFrom(tone(0.08))
    expect(level).toBeGreaterThan(0.3)
    expect(level).toBeLessThan(0.9)
  })
})

describe("pickRecordingType with a voice", () => {
  it("names a sound format too, or the browser may record without it", () => {
    expect(pickRecordingType({ sound: true }, () => true)).toBe(
      "video/mp4;codecs=avc1,mp4a.40.2"
    )
    const firefox = new Set(["video/webm;codecs=vp8,opus", "video/webm"])
    expect(
      pickRecordingType({ sound: true }, (type) => firefox.has(type))
    ).toBe("video/webm;codecs=vp8,opus")
  })
})
