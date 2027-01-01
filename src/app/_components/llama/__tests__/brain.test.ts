import { describe, expect, it } from "vitest"

import {
  askLlama,
  dragLlama,
  dropLlama,
  hasKicked,
  liftLlama,
  llamaFrame,
  petLlama,
  sendLlamaHome,
  startLlama,
  stepLlama,
  strokeLlama,
  type Llama,
  type Mode,
  type World,
} from "../brain"
import { kickBall, stepBall, tossBall, type Ball } from "../ball"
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
          expect(l.tuft?.x).toBeCloseTo(l.x + l.facing * 213 * world.scale, 0)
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

  it.each([
    ["jump", "jump"],
    ["dance", "dance"],
    ["sleep", "sleep"],
  ] as const)("does what it's asked: %s", (wish, mode) => {
    for (const busy of ["idle", "walk", "turn", "graze"] as const) {
      const llama = until(startLlama(world, 500, dice(3)), busy, dice(3))
      const modes = new Set<Mode>()
      live(askLlama(llama, wish), 5, { look: (l) => modes.add(l.mode) })
      expect(modes).toContain(mode)
    }
    // And then it goes back to its day.
    const idle = until(startLlama(world, 500, dice(1)), "idle")
    const modes = new Set<Mode>()
    live(askLlama(idle, wish), 60, { look: (l) => modes.add(l.mode) })
    expect(modes).toContain("walk")
  })

  it("leaves the ground when it jumps, and comes back to it", () => {
    let top = 0
    const idle = until(startLlama(world, 500, dice(1)), "idle")
    const after = live(askLlama(idle, "jump"), 3, {
      look: (l) => (top = Math.max(top, l.lift)),
    })
    expect(top).toBeGreaterThan(60 * world.scale)
    expect(after.lift).toBe(0)
  })

  it("wakes up for a cuddle, and gets up before anything else", () => {
    const idle = until(startLlama(world, 500, dice(1)), "idle")
    const asleep = until(askLlama(idle, "sleep"), "sleep")
    expect(stepLlama(petLlama(asleep, 3), 1 / 60, world).mode).toBe("sleep-out")
    expect(live(petLlama(asleep, 4), 2.5).mode).toBe("pet")
    expect(live(askLlama(asleep, "wake"), 0.1).mode).toBe("sleep-out")
    expect(live(sendLlamaHome(asleep), 16).mode).toBe("gone")
  })

  /** Both of them on the page, as the stage plays them. */
  function play(room: World, seconds: number, seed: number, at: number) {
    const random = dice(seed)
    let llama = until(startLlama(room, 400, random), "idle", random, room)
    let ball: Ball = tossBall(at, 0)
    let kicks = 0
    for (let i = 0; i < seconds * 60; i++) {
      const now = stepLlama(llama, 1 / 60, { ...room, ball }, random)
      ball = stepBall(ball, 1 / 60, room)
      if (hasKicked(llama, now, { ...room, ball })) {
        kicks++
        // The hoof meets it: in front, near, and near the ground.
        const ahead = (ball.x - now.x) * now.facing
        if (room.width > 600) expect(ahead).toBeGreaterThan(0)
        ball = kickBall(ball, now.facing, room, random)
      }
      llama = now
      expect(llama.x).toBeGreaterThanOrEqual(0)
      expect(llama.x).toBeLessThanOrEqual(room.width)
    }
    return kicks
  }

  it.each([1200, 700, 360])(
    "goes after the ball and kicks it, on a page %i px wide",
    (width) => {
      const room = { width, scale: width < 640 ? 0.42 : 0.5 }
      for (const seed of [1, 7, 42]) {
        for (const at of [40, width / 2, width - 40]) {
          expect(play(room, 60, seed, at)).toBeGreaterThan(3)
        }
      }
    }
  )

  it("drops everything for a ball that's just been given or thrown", () => {
    for (const busy of ["idle", "graze", "walk"] as const) {
      const llama = until(startLlama(world, 500, dice(3)), busy, dice(3))
      const room = { ...world, ball: tossBall(llama.x < 600 ? 1100 : 100, 0) }
      const modes = new Set<Mode>()
      live(askLlama(llama, "play"), 9, { room, look: (l) => modes.add(l.mode) })
      expect(modes).toContain("kick")
      expect(modes).not.toContain("graze-down")
    }
  })

  it("keeps its eyes on a ball in the air, until it can kick it", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const random = dice(seed * 7919)
      let llama = until(startLlama(world, 400, random), "idle", random)
      let ball = tossBall(llama.x < 600 ? llama.x + 160 : llama.x - 160, 320)
      llama = askLlama(llama, "play")
      let waited = 0
      while (llama.mode !== "kick" && waited < 9) {
        waited += 1 / 60
        llama = stepLlama(llama, 1 / 60, { ...world, ball }, random)
        ball = stepBall(ball, 1 / 60, world)
        expect(llama.mode).not.toMatch(/graze/)
      }
      expect(waited).toBeLessThan(6)
    }
  })

  it("lets the ball be once it's put away", () => {
    const random = dice(3)
    const idle = until(startLlama(world, 500, random), "idle", random)
    const ball = tossBall(100, 0)
    const chasing = live(idle, 6, { room: { ...world, ball }, random })
    live(chasing, 60, {
      random,
      look: (l) => l.time > 2 && expect(l.mode).not.toBe("kick"),
    })
  })

  it("waits while you choose, and isn't put off by a pointer going by", () => {
    const walking = until(startLlama(world, 500, dice(3)), "walk", dice(3))
    const waiting = live(walking, 30, { room: { ...world, waiting: true } })
    expect(waiting.mode).toBe("idle")
    const dancing = until(askLlama(waiting, "dance"), "dance")
    expect(strokeLlama(dancing)).toBe(dancing)
    expect(strokeLlama(waiting).cuddles).toBeGreaterThan(0)
  })
})
