import { describe, expect, it } from "vitest"

import { zoomItemSchema } from "@/shared/motion"

import { findZooms, zoomGrid } from "../lib/zoom-finder"

const [w, h, sampleMs] = [320, 180, 200]
type Rect = { x: number; y: number; w: number; h: number; ink?: number }

/** A light app with lines of text: something to see everywhere. */
function page(lines = true) {
  const pixels = new Uint8Array(w * h).fill(240)
  if (lines) {
    for (let y = 20; y < h; y += 12) {
      for (let x = 70; x < 300; x += 4) {
        pixels[y * w + x] = 60
        pixels[y * w + x + 1] = 60
      }
    }
  }
  return pixels
}

/** A box with rows of text in it, as a menu or a dialog has. */
function draw(frame: Uint8Array, rect: Rect) {
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      const row = (y - rect.y) % 8 < 3 && (x - rect.x) % 5 < 3
      frame[y * w + x] = rect.ink ?? (row ? 20 : 170)
    }
  }
}

/** Films `paint` over the page for `durationMs`. */
function film(
  durationMs: number,
  paint: (frame: Uint8Array, atMs: number) => void,
  base = () => page()
) {
  const count = durationMs / sampleMs
  const data = new Uint8Array(count * w * h)
  for (let i = 0; i < count; i++) {
    const frame = base()
    paint(frame, i * sampleMs)
    data.set(frame, i * w * h)
  }
  return findZooms({ data, w, h, sampleMs }, durationMs)
}

const menu: Rect = { x: 240, y: 20, w: 60, h: 50 }

describe("findZooms", () => {
  it("goes in just before a menu opens, and stays until it closes", () => {
    const zooms = film(12_000, (frame, ms) => {
      if (ms >= 4000 && ms < 7000) draw(frame, menu)
    })
    expect(zooms).toHaveLength(1)
    const [zoom] = zooms
    expect(zoomItemSchema.safeParse(zoom).success).toBe(true)
    expect(zoom!.startMs).toBeGreaterThanOrEqual(3000)
    expect(zoom!.startMs).toBeLessThan(4000)
    expect(zoom!.endMs).toBeGreaterThanOrEqual(6800)
    expect(zoom!.endMs).toBeLessThan(8200)
    expect(zoom!.x).toBeCloseTo(270 / w, 1)
    expect(zoom!.y).toBeCloseTo(45 / h, 1)
    expect(zoom!.zoom).toBeNull()
  })

  it("ignores the cursor, moving or at rest", () => {
    const cursor = (frame: Uint8Array, x: number, y: number) =>
      draw(frame, { x, y, w: 3, h: 5, ink: 0 })
    const zooms = film(12_000, (frame, ms) => {
      const steps = Math.min(30, ms / sampleMs)
      cursor(frame, 20 + steps * 8, 30 + steps * 4)
    })
    expect(zooms).toEqual([])
  })

  it("follows text typed a letter at a time", () => {
    const zooms = film(
      12_000,
      (frame, ms) => {
        const letters = Math.min(24, Math.max(0, (ms - 3000) / sampleMs))
        for (let i = 0; i < letters; i++) {
          draw(frame, { x: 80 + i * 3, y: 40, w: 2, h: 3, ink: 30 })
        }
      },
      () => page(false)
    )
    expect(zooms).toHaveLength(1)
    expect(zooms[0]!.startMs).toBeLessThan(3400)
    expect(zooms[0]!.endMs).toBeGreaterThan(7600)
    expect(zooms[0]!.x).toBeCloseTo(116 / w, 1)
  })

  it("stays out for a new page, and comes back out when one opens", () => {
    const newPage = film(8000, (frame, ms) => {
      if (ms >= 4000) {
        frame.fill(200)
        for (let i = 0; i < frame.length; i += 5) frame[i] = 30
      }
    })
    expect(newPage).toEqual([])

    const menuThenPage = film(10_000, (frame, ms) => {
      if (ms >= 3000 && ms < 5000) draw(frame, menu)
      if (ms >= 5000) {
        frame.fill(200)
        for (let i = 0; i < frame.length; i += 5) frame[i] = 30
      }
    })
    expect(menuThenPage).toHaveLength(1)
    expect(menuThenPage[0]!.endMs).toBeLessThanOrEqual(5200)
  })

  it("stays out while the page scrolls", () => {
    const zooms = film(8000, (frame, ms) => {
      const shift = ms < 3000 ? 0 : Math.min(60, ((ms - 3000) / sampleMs) * 5)
      const still = page()
      for (let y = 0; y < h - shift; y++) {
        frame.set(still.subarray((y + shift) * w, (y + shift + 1) * w), y * w)
      }
    })
    expect(zooms).toEqual([])
  })

  it("goes to a dialog that darkens the page behind it", () => {
    const zooms = film(10_000, (frame, ms) => {
      if (ms < 4000) return
      for (let i = 0; i < frame.length; i++) frame[i] = frame[i]! * 0.55
      draw(frame, { x: 110, y: 60, w: 100, h: 60 })
    })
    expect(zooms).toHaveLength(1)
    expect(zooms[0]!.x).toBeCloseTo(0.5, 1)
    expect(zooms[0]!.y).toBeCloseTo(0.5, 1)
  })

  it("doesn't go to a message that leaves", () => {
    const zooms = film(12_000, (frame, ms) => {
      if (ms < 1000 || ms >= 7000) return
      draw(frame, { x: 230, y: 150, w: 80, h: 20 })
    })
    // Its arrival is worth it, its end isn't.
    expect(zooms).toHaveLength(1)
    expect(zooms[0]!.startMs).toBeLessThan(1000)
  })

  it("pans between far actions close in time, and never overlaps", () => {
    const zooms = film(14_000, (frame, ms) => {
      if (ms >= 3000) draw(frame, { x: 80, y: 30, w: 40, h: 24 })
      if (ms >= 6000) draw(frame, { x: 250, y: 140, w: 40, h: 24 })
    })
    expect(zooms).toHaveLength(2)
    expect(zooms[0]!.endMs).toBe(zooms[1]!.startMs)
    expect(new Set(zooms.map((zoom) => zoom.id)).size).toBe(2)
  })

  it("lets go of something that never stops moving", () => {
    const zooms = film(40_000, (frame, ms) => {
      if (ms < 2000) return
      draw(frame, {
        x: 100,
        y: 60,
        w: 40,
        h: 30,
        ink: (ms / sampleMs) % 2 ? 20 : 120,
      })
    })
    for (const zoom of zooms) {
      expect(zoom.endMs - zoom.startMs).toBeLessThanOrEqual(15_000)
    }
  })

  it("copes with clips too short to zoom in", () => {
    expect(film(400, () => {})).toEqual([])
    expect(findZooms({ data: new Uint8Array(), w, h, sampleMs }, 1000)).toEqual(
      []
    )
  })
})

describe("zoomGrid", () => {
  it("keeps the clip's shape, with even sides", () => {
    expect(zoomGrid(1920, 1080)).toEqual({ w: 320, h: 180 })
    expect(zoomGrid(1080, 1920)).toEqual({ w: 180, h: 320 })
    expect(zoomGrid(1800, 904).h % 2).toBe(0)
  })
})
