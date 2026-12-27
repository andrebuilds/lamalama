import { afterEach, describe, expect, it, vi } from "vitest"

import {
  constraintsFor,
  deviceProblem,
  levelFrom,
  nameDevices,
  readChoice,
  saveChoice,
} from "../lib/devices"
import { pickRecordingType } from "../lib/recorder"

afterEach(() => vi.unstubAllGlobals())

describe("the remembered device", () => {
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
    expect(readChoice("microphone")).toBe("off")
  })

  it("comes back next time, and leaves nothing behind when off", () => {
    const items = stubStorage()
    saveChoice("microphone", "abc")
    expect(readChoice("microphone")).toBe("abc")
    expect(readChoice("camera")).toBe("off")
    saveChoice("microphone", "off")
    expect(readChoice("microphone")).toBe("off")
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
    expect(() => saveChoice("microphone", "abc")).not.toThrow()
    expect(readChoice("microphone")).toBe("off")
  })
})

describe("constraintsFor", () => {
  it("prefers the chosen device but takes another if it's gone", () => {
    expect(constraintsFor("microphone", "abc")).toMatchObject({
      audio: { deviceId: { ideal: "abc" } },
    })
    expect(constraintsFor("camera", "abc")).toMatchObject({
      video: { deviceId: { ideal: "abc" } },
    })
    expect(constraintsFor("camera", "default").video).not.toHaveProperty(
      "deviceId"
    )
  })
})

describe("deviceProblem", () => {
  it.each([
    ["NotAllowedError", "blocked the camera"],
    ["NotFoundError", "find a camera"],
    ["NotReadableError", "Another app is using your camera"],
    ["AbortError", "start your camera"],
  ])("explains %s", (name, words) => {
    expect(deviceProblem("camera", new DOMException("x", name))).toContain(
      words
    )
  })
})

describe("nameDevices", () => {
  const input = (deviceId: string, label: string) => ({
    kind: "audioinput" as const,
    deviceId,
    label,
  })
  const all = [
    input("default", "Predefinito - Cuffie (Sony WH-1000XM5)"),
    input("communications", "Comunicazioni - Cuffie (Sony WH-1000XM5)"),
    input("a1", "Microfono (Realtek Audio)"),
    input("b2", "Cuffie (Sony WH-1000XM5)"),
    { ...input("c3", "Integrated Webcam"), kind: "videoinput" as const },
  ]

  it("lists the real ones, and says which one the default is", () => {
    const { devices, current } = nameDevices("microphone", all, {
      id: "default",
      label: "Predefinito - Cuffie (Sony WH-1000XM5)",
    })
    expect(devices.map(({ id }) => id)).toEqual(["a1", "b2"])
    expect(current).toBe("Cuffie (Sony WH-1000XM5)")
  })

  it("goes by the id when the browser gives it", () => {
    expect(
      nameDevices("microphone", all, { id: "a1", label: "?" }).current
    ).toBe("Microfono (Realtek Audio)")
    expect(nameDevices("camera", all, { id: "c3", label: "" }).current).toBe(
      "Integrated Webcam"
    )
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
