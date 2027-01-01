import { describe, expect, it } from "vitest"

import {
  ballSize,
  dragBall,
  kickBall,
  stepBall,
  throwBall,
  tossBall,
  type Ball,
} from "../ball"

const world = { width: 1200, scale: 0.5 }
const radius = (ballSize * world.scale) / 2

function live(ball: Ball, seconds: number, look?: (ball: Ball) => void) {
  for (let i = 0; i < seconds * 60; i++) {
    ball = stepBall(ball, 1 / 60, world)
    look?.(ball)
  }
  return ball
}

describe("the ball", () => {
  it("drops in, bounces lower and lower, and comes to rest", () => {
    const tops: number[] = []
    let before = tossBall(600, 700)
    let rising = false
    const ball = live(before, 8, (now) => {
      if (rising && now.lift < before.lift) tops.push(before.lift)
      rising = now.lift > before.lift
      before = now
    })
    expect(tops.length).toBeGreaterThan(2)
    expect(tops).toEqual([...tops].sort((a, b) => b - a))
    expect(ball).toMatchObject({ lift: 0, vx: 0, vy: 0 })
  })

  it("never leaves the page, however hard it's thrown", () => {
    for (const vx of [-9000, -900, 900, 9000]) {
      live(throwBall(tossBall(600, 300), vx, 2000), 6, (ball) => {
        expect(ball.x).toBeGreaterThanOrEqual(radius)
        expect(ball.x).toBeLessThanOrEqual(world.width - radius)
        expect(ball.lift).toBeGreaterThanOrEqual(0)
      })
    }
  })

  it("rolls the way it goes", () => {
    const right = live(kickBall({ ...tossBall(300, 0), vy: 0 }, 1, world), 0.5)
    expect(right.x).toBeGreaterThan(300)
    expect(right.turned).toBeGreaterThan(0)
    const left = live(kickBall({ ...tossBall(900, 0), vy: 0 }, -1, world), 0.5)
    expect(left.x).toBeLessThan(900)
    expect(left.turned).toBeLessThan(0)
  })

  it("stays where it's held, and flies when let go", () => {
    const held = dragBall(tossBall(600, 0), 400, 250, world)
    expect(live(held, 1)).toMatchObject({ x: 400, lift: 250, held: true })
    const thrown = throwBall(held, 500, 300)
    expect(thrown.held).toBe(false)
    expect(live(thrown, 0.1).x).toBeGreaterThan(400)
  })

  it("fits when the window gets narrower", () => {
    const ball = stepBall(tossBall(1150, 0), 1 / 60, { ...world, width: 400 })
    expect(ball.x).toBeLessThanOrEqual(400 - radius)
  })
})
