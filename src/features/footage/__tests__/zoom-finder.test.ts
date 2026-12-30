import { describe, expect, it } from "vitest"

import { zoomItemSchema } from "@/shared/motion"

import { isScroll, trackCursor } from "../lib/cursor-track"
import { findZooms, zoomGrid } from "../lib/zoom-finder"

const [w, h, sampleMs] = [480, 270, 200]
type Rect = { x: number; y: number; w: number; h: number; ink?: number }

/** A light app with lines of words of different lengths. */
function page(seed = 1, shift = 0) {
  const pixels = new Uint8Array(w * h).fill(240)
  for (let y = 0; y < h; y++) {
    const at = y + shift
    const line = Math.floor(at / 18)
    if (at % 18 > 5) continue
    const length = 90 + ((line * 7919 * seed) % 330)
    for (let x = 20; x < length; x++) {
      if ((x * (3 + ((line * seed) % 4))) % 11 < 6) pixels[y * w + x] = 60
    }
  }
  return pixels
}

/** A box with rows of text in it, as a menu or a dialog has. */
function draw(frame: Uint8Array, rect: Rect) {
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      const row = (y - rect.y) % 12 < 4 && (x - rect.x) % 7 < 4
      frame[y * w + x] = rect.ink ?? (row ? 20 : 170)
    }
  }
}

type Stop = { ms: number; x: number; y: number }
/** The cursor goes from stop to stop, taking 600ms to get to each. */
function cursorAt(stops: Stop[], ms: number) {
  const next = stops.findIndex((stop) => stop.ms > ms)
  const last = next === -1 ? stops.at(-1)! : (stops[next - 1] ?? stops[0]!)
  const to = next === -1 ? last : stops[next]!
  const t = Math.min(1, Math.max(0, (ms - (to.ms - 600)) / 600))
  return { x: last.x + (to.x - last.x) * t, y: last.y + (to.y - last.y) * t }
}

/** Films `paint` over `base`, with the cursor on top. */
function film(
  durationMs: number,
  paint: (frame: Uint8Array, atMs: number) => void,
  {
    stops,
    base = () => page(),
  }: { stops?: Stop[]; base?: (ms: number) => Uint8Array } = {}
) {
  const count = durationMs / sampleMs
  const data = new Uint8Array(count * w * h)
  for (let i = 0; i < count; i++) {
    const ms = i * sampleMs
    const frame = base(ms)
    paint(frame, ms)
    if (stops) {
      const { x, y } = cursorAt(stops, ms)
      draw(frame, { x: Math.round(x), y: Math.round(y), w: 4, h: 6, ink: 0 })
    }
    data.set(frame, i * w * h)
  }
  return { data, w, h, sampleMs }
}
const nothing = () => {}

const menu: Rect = { x: 360, y: 30, w: 90, h: 75 }

describe("trackCursor", () => {
  it("follows the cursor from place to place", () => {
    const stops = [
      { ms: 0, x: 400, y: 200 },
      { ms: 2000, x: 60, y: 40 },
      { ms: 5000, x: 300, y: 150 },
    ]
    const track = trackCursor(film(7000, nothing, { stops }), 18)
    expect(track.at[3000 / sampleMs]!.x).toBeCloseTo(62 / w, 1)
    expect(track.at[3000 / sampleMs]!.y).toBeCloseTo(43 / h, 1)
    expect(track.moved[3000 / sampleMs]).toBe(false)
    expect(track.at[6000 / sampleMs]!.x).toBeCloseTo(302 / w, 1)
    expect(track.page).not.toContain(true)
  })

  it("tells a scroll, even a long one, from a new page", () => {
    expect(isScroll(page(1), page(1, 40), w, h)).toBe(true)
    expect(isScroll(page(1, 170), page(1), w, h)).toBe(true)
    expect(isScroll(page(1), page(5), w, h)).toBe(false)
    const blank = new Uint8Array(w * h).fill(240)
    expect(isScroll(page(1), blank, w, h)).toBe(false)
  })
})

describe("findZooms", () => {
  it("goes to where the cursor clicked for a new page", () => {
    const stops = [
      { ms: 0, x: 400, y: 200 },
      { ms: 3000, x: 40, y: 40 },
    ]
    const zooms = findZooms(
      film(10_000, nothing, { stops, base: (ms) => page(ms < 5000 ? 1 : 5) }),
      10_000
    )
    expect(zooms).toHaveLength(1)
    const [zoom] = zooms
    expect(zoomItemSchema.safeParse(zoom).success).toBe(true)
    // It leaves early enough to be there for the click, and stays a while.
    expect(zoom!.startMs).toBeGreaterThanOrEqual(3400)
    expect(zoom!.startMs).toBeLessThanOrEqual(3800)
    expect(zoom!.endMs).toBeGreaterThanOrEqual(6500)
    expect(zoom!.x).toBeCloseTo(42 / w, 1)
    expect(zoom!.y).toBeCloseTo(43 / h, 1)
  })

  it("doesn't take a page that is still loading for a second click", () => {
    const stops = [
      { ms: 0, x: 400, y: 200 },
      { ms: 3000, x: 40, y: 40 },
    ]
    const seed = (ms: number) => (ms < 5000 ? 1 : ms < 5800 ? 5 : 7)
    const zooms = findZooms(
      film(12_000, nothing, { stops, base: (ms) => page(seed(ms)) }),
      12_000
    )
    expect(zooms).toHaveLength(1)
  })

  it("stays out while the page scrolls", () => {
    const stops = [
      { ms: 0, x: 400, y: 200 },
      { ms: 2000, x: 300, y: 130 },
    ]
    const zooms = findZooms(
      film(9000, nothing, {
        stops,
        base: (ms) =>
          page(1, ms < 4000 ? 0 : Math.min(160, ((ms - 4000) / 200) * 32)),
      }),
      9000
    )
    expect(zooms).toEqual([])
  })

  it("comes back out when the page starts to scroll", () => {
    const stops = [
      { ms: 0, x: 400, y: 200 },
      { ms: 3000, x: 40, y: 40 },
    ]
    const zooms = findZooms(
      film(12_000, nothing, {
        stops,
        base: (ms) =>
          ms < 5000
            ? page(1)
            : page(5, ms < 6400 ? 0 : Math.min(160, ((ms - 6400) / 200) * 32)),
      }),
      12_000
    )
    expect(zooms).toHaveLength(1)
    expect(zooms[0]!.endMs).toBeLessThanOrEqual(6600)
  })

  it("shows a menu until it closes, and not its closing", () => {
    const stops = [
      { ms: 0, x: 100, y: 200 },
      { ms: 3000, x: 380, y: 18 },
    ]
    const zooms = findZooms(
      film(
        13_000,
        (frame, ms) => {
          if (ms >= 4000 && ms < 7000) draw(frame, menu)
        },
        { stops }
      ),
      13_000
    )
    expect(zooms).toHaveLength(1)
    expect(zooms[0]!.startMs).toBeLessThan(3000)
    expect(zooms[0]!.endMs).toBeGreaterThanOrEqual(7000)
    expect(zooms[0]!.x).toBeCloseTo(405 / w, 1)
  })

  it("ignores what lights up under the cursor, coming and going", () => {
    // The first real recording started on a link that was blue, and went
    // back to black when the cursor left.
    const link = { x: 100, y: 100, w: 120, h: 14 }
    const stops = [
      { ms: 0, x: 150, y: 104 },
      { ms: 1600, x: 330, y: 210 },
      { ms: 4000, x: 160, y: 104 },
      { ms: 7000, x: 400, y: 40 },
    ]
    const zooms = findZooms(
      film(
        10_000,
        (frame, ms) => {
          const { x, y } = cursorAt(stops, ms)
          const over =
            x >= link.x &&
            x <= link.x + link.w &&
            y >= link.y - 4 &&
            y <= link.y + link.h
          draw(frame, { ...link, ink: over ? 110 : 60 })
        },
        { stops }
      ),
      10_000
    )
    expect(zooms).toEqual([])
  })

  it("follows text typed a letter at a time", () => {
    const zooms = findZooms(
      film(
        12_000,
        (frame, ms) => {
          const letters = Math.min(24, Math.max(0, (ms - 4000) / sampleMs))
          for (let i = 0; i < letters; i++) {
            draw(frame, { x: 120 + i * 5, y: 60, w: 3, h: 5, ink: 30 })
          }
        },
        { base: () => new Uint8Array(w * h).fill(240) }
      ),
      12_000
    )
    expect(zooms).toHaveLength(1)
    expect(zooms[0]!.startMs).toBeLessThan(4000)
    expect(zooms[0]!.endMs).toBeGreaterThan(9000)
    expect(zooms[0]!.x).toBeCloseTo(180 / w, 1)
  })

  it("goes to a dialog that darkens the page behind it", () => {
    const zooms = findZooms(
      film(10_000, (frame, ms) => {
        if (ms < 4000) return
        for (let i = 0; i < frame.length; i++) frame[i] = frame[i]! * 0.55
        draw(frame, { x: 165, y: 90, w: 150, h: 90 })
      }),
      10_000
    )
    expect(zooms).toHaveLength(1)
    expect(zooms[0]!.x).toBeCloseTo(0.5, 1)
    expect(zooms[0]!.y).toBeCloseTo(0.5, 1)
  })

  it("pans between far clicks close in time, and never overlaps", () => {
    const stops = [
      { ms: 0, x: 240, y: 200 },
      { ms: 2500, x: 40, y: 40 },
      { ms: 6000, x: 420, y: 230 },
    ]
    const zooms = findZooms(
      film(14_000, nothing, {
        stops,
        base: (ms) => page(ms < 4000 ? 1 : ms < 7000 ? 5 : 7),
      }),
      14_000
    )
    expect(zooms).toHaveLength(2)
    expect(zooms[0]!.endMs).toBe(zooms[1]!.startMs)
  })

  it("copes with clips too short to zoom in", () => {
    expect(findZooms(film(400, nothing), 400)).toEqual([])
    const empty = { data: new Uint8Array(), w, h, sampleMs }
    expect(findZooms(empty, 1000)).toEqual([])
  })
})

describe("zoomGrid", () => {
  it("keeps the clip's shape, with even sides", () => {
    expect(zoomGrid(1920, 1080)).toEqual({ w: 480, h: 270 })
    expect(zoomGrid(1080, 1920)).toEqual({ w: 270, h: 480 })
    expect(zoomGrid(1800, 904).h % 2).toBe(0)
  })
})
