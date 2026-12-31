import { describe, expect, it } from "vitest"

import {
  dragLlama,
  dropLlama,
  liftLlama,
  llamaFrame,
  petLlama,
  sendLlamaHome,
  startLlama,
  stepLlama,
  type Llama,
  type Mode,
  type World,
} from "../brain"
import { clips } from "../clips"

const world: World = { width: 1200, scale: 0.45 }

/** The same "random" numbers every time. */
function dice(seed: number) {
  let state = seed
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648
    return state / 2147483648
  }
}

/** Lives for a while, 60 steps a second, looking at every moment. */
function live(
  llama: Llama,
  seconds: number,
  {
    room = world,
    random = dice(1),
    look,
  }: { room?: World; random?: () => number; look?: (l: Llama) => void } = {}
) {
  for (let i = 0; i < seconds * 60; i++) {
    llama = stepLlama(llama, 1 / 60, room, random)
    look?.(llama)
  }
  return llama
}

function until(llama: Llama, mode: Mode, random = dice(1), room = world) {
  for (let i = 0; i < 60 * 240 && llama.mode !== mode; i++) {
    llama = stepLlama(llama, 1 / 60, room, random)
  }
  expect(llama.mode).toBe(mode)
  return llama
}

describe("the llama", () => {
  it("falls in from above, lands and gets on with its day", () => {
    const modes = new Set<Mode>()
    const landed = live(startLlama(world, 900, dice(2)), 120, {
      look: (l) => modes.add(l.mode),
    })
    expect([...modes].slice(0, 3)).toEqual(["fall", "land", "idle"])
    for (const mode of ["walk", "graze-down", "graze", "graze-up"] as const) {
      expect(modes).toContain(mode)
    }
    expect(landed.lift).toBe(0)
  })

  it.each([1200, 700, 360, 90])(
    "stays on a page %i px wide, with a picture for every moment",
    (width) => {
      for (const seed of [1, 7, 42]) {
        const room = { width, scale: 0.35 }
        live(startLlama(room, 700, dice(seed)), 180, {
          room,
          random: dice(seed),
          look: (l) => {
            expect(l.x).toBeGreaterThanOrEqual(0)
            expect(l.x).toBeLessThanOrEqual(width)
            const { clip, frame } = llamaFrame(l)
            expect(frame).toBeGreaterThanOrEqual(0)
            expect(frame).toBeLessThan(clips[clip].frames)
          },
        })
      }
    }
  )

  it("walks the way it faces, and eats with its nose in the grass", () => {
    let last: Llama | null = null
    live(startLlama(world, 500, dice(3)), 240, {
      random: dice(3),
      look: (l) => {
        if (last?.mode === "walk" && l.mode === "walk" && l.x !== last.x) {
          expect(Math.sign(l.x - last.x)).toBe(l.facing)
        }
        if (l.mode === "graze") {
          expect(l.tuft?.x).toBeCloseTo(l.x + l.facing * 251 * world.scale, 0)
        }
        last = l
      },
    })
  })

  it("turns round before it goes the other way", () => {
    let last: Llama | null = null
    let turns = 0
    live(startLlama(world, 500, dice(3)), 240, {
      random: dice(3),
      look: (l) => {
        if (last && l.facing !== last.facing) {
          turns++
          expect(last.mode).toBe("turn")
          expect(l.mode).not.toBe("turn")
        }
        if (last?.mode === "turn" && l.mode === "turn") {
          expect(l.x).toBe(last.x)
        }
        last = l
      },
    })
    expect(turns).toBeGreaterThan(3)
  })

  it("leaves less and less grass, then none", () => {
    const grazing = until(startLlama(world, 500, dice(3)), "graze", dice(3))
    const bites: number[] = []
    const after = live(grazing, 4.4, {
      look: (l) => l.tuft && bites.push(l.tuft.bites),
    })
    expect([...new Set(bites)]).toEqual([0, 1, 2, 3])
    expect(live(after, 3).tuft).toBeNull()
  })

  it("stops for a cuddle, and lifts its head from the grass first", () => {
    const idle = until(startLlama(world, 500, dice(1)), "idle")
    expect(live(petLlama(idle), 1).mode).toBe("pet")
    expect(live(petLlama(idle), 3.5).mode).not.toMatch(/^pet/)

    const grazing = until(idle, "graze")
    const next = stepLlama(petLlama(grazing, 3), 1 / 60, world, dice(1))
    expect(next.mode).toBe("graze-up")
    expect(live(next, 2).mode).toBe("pet")
  })

  it("can be picked up and dropped anywhere on the page", () => {
    const idle = until(startLlama(world, 500, dice(1)), "idle")
    const held = dragLlama(liftLlama(idle), 5000, 300, world)
    expect(held.x).toBeLessThan(world.width)
    expect(live(held, 2)).toMatchObject({ mode: "held", lift: 300 })
    const dropped = dropLlama(held)
    expect(dropped.mode).toBe("fall")
    expect(live(dropped, 0.7)).toMatchObject({ mode: "land", lift: 0 })
  })

  it.each([
    "fall",
    "land",
    "idle",
    "walk",
    "turn",
    "graze",
    "pet",
    "held",
  ] as const)("goes home when told to, even during: %s", (mode) => {
    let llama = startLlama(world, 500, dice(3))
    if (mode === "pet") {
      llama = live(petLlama(until(llama, "idle", dice(3)), 9), 1)
    } else if (mode === "held") {
      llama = dragLlama(liftLlama(until(llama, "idle")), 600, 200, world)
    } else {
      llama = until(llama, mode, dice(3))
    }
    expect(llama.mode).toBe(mode)
    expect(live(sendLlamaHome(llama), 14).mode).toBe("gone")
  })
})
