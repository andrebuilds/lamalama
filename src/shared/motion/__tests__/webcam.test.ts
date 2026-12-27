import { describe, expect, it } from "vitest"

import {
  defaultPresentation,
  defaultWebcam,
  hideWebcam,
  presentationFor,
  webcamBox,
  webcamPresence,
} from "../index"

const whole = { cameraMs: 10_000, durationMs: 10_000 }

describe("webcamPresence", () => {
  it("shows all along unless it's off", () => {
    expect(webcamPresence(defaultWebcam, 0, whole)).toBe(1)
    expect(webcamPresence(defaultWebcam, 10_000, whole)).toBe(1)
    expect(webcamPresence({ ...defaultWebcam, shown: false }, 500, whole)).toBe(
      0
    )
  })

  it("fades out for a hidden stretch and back in after it", () => {
    const webcam = hideWebcam(defaultWebcam, 2000, 4000)
    const at = (ms: number) => webcamPresence(webcam, ms, whole)
    expect(at(1000)).toBe(1)
    expect(at(1875)).toBe(0.5)
    expect(at(3000)).toBe(0)
    expect(at(4125)).toBe(0.5)
    expect(at(5000)).toBe(1)
  })

  it("is gone from the first frame when hidden from the start", () => {
    expect(webcamPresence(hideWebcam(defaultWebcam, 0, 2000), 0, whole)).toBe(0)
  })

  it("leaves when the camera was unplugged, instead of freezing", () => {
    const cut = { cameraMs: 6000, durationMs: 10_000 }
    expect(webcamPresence(defaultWebcam, 5000, cut)).toBe(1)
    expect(webcamPresence(defaultWebcam, 6000, cut)).toBe(0)
    expect(webcamPresence(defaultWebcam, 9000, cut)).toBe(0)
  })

  it("stays to the end when the two files differ by a moment", () => {
    const close = { cameraMs: 9700, durationMs: 10_000 }
    expect(webcamPresence(defaultWebcam, 9900, close)).toBe(1)
  })
})

describe("webcamBox", () => {
  const stage = { width: 1920, height: 1080 }

  it("sits in its corner, sized by the stage's short side", () => {
    const box = webcamBox(defaultWebcam, { ...stage, zoom: 1 })
    expect(box.size).toBeCloseTo(280.8)
    expect(box.left + box.size).toBeCloseTo(1920 - 43.2)
    expect(box.top + box.size).toBeCloseTo(1080 - 43.2)
    const tall = webcamBox(defaultWebcam, {
      width: 1080,
      height: 1920,
      zoom: 1,
    })
    expect(tall.size).toBeCloseTo(280.8)
  })

  it("shrinks into its corner as the shot zooms in, only if asked", () => {
    const near = webcamBox(defaultWebcam, { ...stage, zoom: 3 })
    expect(near.size).toBeCloseTo(280.8 * 0.65)
    expect(near.left + near.size).toBeCloseTo(1920 - 43.2)
    const fixed = { ...defaultWebcam, shrinkOnZoom: false }
    expect(webcamBox(fixed, { ...stage, zoom: 3 }).size).toBeCloseTo(280.8)
  })
})

describe("hideWebcam", () => {
  it("joins stretches that meet and keeps them in order", () => {
    let webcam = hideWebcam(defaultWebcam, 5000, 6000)
    webcam = hideWebcam(webcam, 1000, 2000)
    webcam = hideWebcam(webcam, 1500, 3000)
    expect(webcam.hidden).toEqual([
      { startMs: 1000, endMs: 3000 },
      { startMs: 5000, endMs: 6000 },
    ])
    expect(hideWebcam(webcam, 4000, 4000)).toBe(webcam)
  })
})

describe("the presentation", () => {
  it("keeps webcam settings, and adds none to clips without them", () => {
    const stored = { ...defaultPresentation, webcam: defaultWebcam }
    expect(presentationFor(stored, {}).webcam).toEqual(defaultWebcam)
    expect(presentationFor(defaultPresentation, {})).not.toHaveProperty(
      "webcam"
    )
  })
})
