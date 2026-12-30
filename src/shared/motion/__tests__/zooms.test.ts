import { describe, expect, it } from "vitest"

import {
  defaultPresentation,
  noZooms,
  parseAutoZooms,
  placeZoom,
  presentationFor,
  shotsWithZooms,
  stageCamera,
  zoomFocus,
  zoomLevel,
  type Shot,
  type ZoomItem,
} from "../index"

const item = (patch: Partial<ZoomItem> = {}): ZoomItem => ({
  id: "a",
  startMs: 2000,
  endMs: 5000,
  x: 0.8,
  y: 0.2,
  fit: 2.5,
  zoom: null,
  ...patch,
})
const zooms = (...items: ZoomItem[]) => ({ ...noZooms, items })
const same = (ms: number) => ms
const tilted: Shot = {
  camera: { tilt: 12, turn: 0, roll: 0, zoom: 1, focusX: 0.5, focusY: 0.5 },
  transitionMs: 500,
  easing: "smooth",
  drift: 0,
}

describe("zoomLevel", () => {
  it("follows the strength, but never cuts off what it shows", () => {
    expect(zoomLevel(item(), "soft")).toBeLessThan(zoomLevel(item(), "medium"))
    expect(zoomLevel(item(), "medium")).toBeLessThan(
      zoomLevel(item(), "strong")
    )
    expect(zoomLevel(item({ fit: 1.5 }), "strong")).toBe(1.5)
    expect(zoomLevel(item({ zoom: 3 }), "soft")).toBe(3)
  })
})

describe("zoomFocus", () => {
  it("brings a place to the middle, and never leaves the frame", () => {
    // Zooming about f shows `at` at f + (at − f) × zoom.
    const lands = (at: number, zoom: number) => {
      const f = zoomFocus(at, zoom)
      return f + (at - f) * zoom
    }
    expect(lands(0.5, 2)).toBeCloseTo(0.5)
    expect(lands(0.6, 2)).toBeCloseTo(0.5)
    expect(zoomFocus(0.99, 1.7)).toBe(1)
    expect(zoomFocus(0.01, 1.7)).toBe(0)
    expect(zoomFocus(0.3, 1)).toBe(0.3)
  })
})

describe("placeZoom", () => {
  it("stops at its neighbours, or refuses when there's no room", () => {
    const items = [item(), item({ id: "b", startMs: 7000, endMs: 9000 })]
    const moved = placeZoom(
      items,
      item({ startMs: 5500, endMs: 8000 }),
      10_000
    )!
    expect(moved.map((z) => [z.id, z.startMs, z.endMs])).toEqual([
      ["a", 5500, 7000],
      ["b", 7000, 9000],
    ])
    expect(
      placeZoom(items, item({ id: "c", startMs: 4900, endMs: 5200 }), 10_000)
    ).toBeNull()
    expect(
      placeZoom([], item({ startMs: 9000, endMs: 12_000 }), 10_000)![0]!.endMs
    ).toBe(10_000)
  })
})

describe("shotsWithZooms", () => {
  it("leaves shots alone without zooms, or with them off", () => {
    const shots = [{ atMs: 0, shot: tilted }]
    expect(shotsWithZooms(shots, undefined, same)).toBe(shots)
    expect(
      shotsWithZooms(shots, { ...zooms(item()), enabled: false }, same)
    ).toBe(shots)
  })

  it("goes in and back out, keeping the shot's angle", () => {
    const result = shotsWithZooms(
      [{ atMs: 0, shot: tilted }],
      zooms(item()),
      same
    )
    expect(result.map((entry) => entry.atMs)).toEqual([0, 2000, 5000])
    expect(result[1]!.shot.camera).toMatchObject({ tilt: 12, zoom: 1.7 })
    expect(result[2]!.shot.camera).toEqual(tilted.camera)
  })

  it("turns with a shot set during a zoom, in one move", () => {
    const result = shotsWithZooms(
      [{ atMs: 3000, shot: tilted }],
      zooms(item()),
      same
    )
    // Aim, go in already turning, come back to the shot: nothing at 3000.
    expect(result.map((entry) => entry.atMs)).toEqual([2000, 2000, 5000])
    expect(result[1]!.shot.camera).toMatchObject({ tilt: 12, zoom: 1.7 })
    expect(result[2]!.shot.camera).toEqual(tilted.camera)
  })

  it("never jerks for a shot that pushes in during a zoom", () => {
    // From a real clip: "Push in" on a moment half a second into a zoom sent
    // the camera from a glide to full speed, and it never came back out.
    const pushIn: Shot = {
      camera: { ...tilted.camera, tilt: 0, zoom: 1.8 },
      transitionMs: 800,
      easing: "smooth",
      drift: 0,
    }
    for (const atMs of [1500, 2483, 4000]) {
      const camera = stageCamera({
        presentation: { ...defaultPresentation, zooms: zooms(item()) },
        shots: [{ atMs, shot: pushIn }],
        durationMs: 12_000,
      })
      for (let ms = 0; ms < 11_000; ms += 20) {
        const speed = Math.abs(
          Math.log(camera(ms + 20).zoom / camera(ms).zoom) / 0.02
        )
        expect(speed).toBeLessThan(0.65)
      }
      expect(camera(10_000).zoom).toBeCloseTo(1, 2)
    }
  })

  it("goes straight to a shot set as the zoom ends", () => {
    const result = shotsWithZooms(
      [{ atMs: 5600, shot: tilted }],
      zooms(item()),
      same
    )
    expect(result.map((entry) => entry.atMs)).toEqual([2000, 2000, 5000])
    expect(result[2]!.shot.camera).toEqual(tilted.camera)
  })

  it("pans to the next one when they're close", () => {
    const result = shotsWithZooms(
      [],
      zooms(item(), item({ id: "b", startMs: 5000, endMs: 8000, x: 0.1 })),
      same
    )
    // The first two are at once: aim, then go in.
    expect(result.map((entry) => entry.atMs)).toEqual([2000, 2000, 5000, 8000])
    expect(result.map((entry) => entry.shot.camera.zoom)).toEqual([
      1, 1.7, 1.7, 1,
    ])
  })

  it("drops a zoom whose footage is cut", () => {
    const cut = (ms: number) => Math.min(ms, 2000)
    expect(shotsWithZooms([], zooms(item()), cut)).toEqual([])
  })

  it("moves the camera in the video", () => {
    const camera = stageCamera({
      presentation: { ...defaultPresentation, zooms: zooms(item()) },
      shots: [],
      durationMs: 10_000,
    })
    expect(camera(1000).zoom).toBeCloseTo(1, 2)
    expect(camera(4500).zoom).toBeCloseTo(1.7, 2)
    expect(camera(9000).zoom).toBeCloseTo(1, 2)
  })

  it("starts and lands softly, with no jolt on the way", () => {
    const camera = stageCamera({
      presentation: { ...defaultPresentation, zooms: zooms(item()) },
      shots: [],
      durationMs: 10_000,
    })
    const speed = (ms: number) =>
      Math.abs(Math.log(camera(ms + 20).zoom / camera(ms - 20).zoom)) / 0.04
    for (const edge of [2000, 5000]) {
      // Barely moving a fifth of a second in: a spring is at full speed.
      expect(speed(edge + 200)).toBeLessThan(0.15)
      const speeds = Array.from({ length: 100 }, (_, i) => speed(edge + i * 20))
      expect(Math.max(...speeds)).toBeLessThan(0.65)
      // It takes its time.
      expect(
        Math.abs(Math.log(camera(edge + 1000).zoom / 1.7))
      ).toBeGreaterThan(0.05)
      expect(speed(edge + 2100)).toBeLessThan(0.02)
    }
  })

  it("goes straight to its place, without drifting across the screen", () => {
    const camera = stageCamera({
      presentation: { ...defaultPresentation, zooms: zooms(item()) },
      shots: [],
      durationMs: 10_000,
    })
    // The point that ends up at the edge of the zoom never moves.
    const focus = camera(4500).focusX
    for (let ms = 2000; ms < 7500; ms += 100) {
      expect(camera(ms).focusX).toBeCloseTo(focus, 5)
    }
  })

  it("flows on when a zoom ends before it's all the way in", () => {
    const camera = stageCamera({
      presentation: {
        ...defaultPresentation,
        zooms: zooms(item({ endMs: 2900 })),
      },
      shots: [],
      durationMs: 10_000,
    })
    let last = camera(1900).zoom
    for (let ms = 1920; ms < 6000; ms += 20) {
      const { zoom } = camera(ms)
      expect(Math.abs(zoom - last)).toBeLessThan(0.03)
      last = zoom
    }
    expect(last).toBeCloseTo(1, 2)
  })
})

describe("zooms found in a clip", () => {
  const found = (on: boolean) => ({ version: 2, on, items: [item()] })

  it("are used until someone changes them, if they're on", () => {
    expect(presentationFor(null, {}, found(true)).zooms?.items).toHaveLength(1)
    expect(presentationFor(null, {}, found(false)).zooms).toBeUndefined()
    const own = { ...defaultPresentation, zooms: zooms() }
    expect(presentationFor(own, {}, found(true)).zooms?.items).toEqual([])
  })

  it("leave clips without any exactly as they were", () => {
    expect(JSON.stringify(presentationFor(defaultPresentation, {}, null))).toBe(
      JSON.stringify(presentationFor(defaultPresentation, {}))
    )
    // Found by the first version, which looked at changes, not clicks.
    expect(parseAutoZooms({ version: 1, on: true, items: [] })).toBeNull()
  })
})
