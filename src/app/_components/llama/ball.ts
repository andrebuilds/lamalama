// The llama's ball: where it is and how it flies, with no drawing in it.
// Same units as the brain; `x` is its middle, `lift` its lowest point.
import type { World } from "./brain"

export type Ball = {
  x: number
  /** Height above the ground, in px. */
  lift: number
  vx: number
  /** Up is positive, px/s. */
  vy: number
  /** How far it has rolled, in turns; to the right is positive. */
  turned: number
  /** In the hand of whoever is playing. */
  held: boolean
}

/** Across, in the frames' pixels. */
export const ballSize = 142
/** Lighter than the llama: a beach ball takes its time. */
const gravity = 1700
const fastest = 2200

type Page = Pick<World, "width" | "scale">

const limit = (value: number, most: number) =>
  Math.min(most, Math.max(-most, value))

const inside = ({ width, scale }: Page, x: number) => {
  const radius = (ballSize * scale) / 2
  return Math.max(radius, Math.min(width - radius, x))
}

/** Let go at that height. */
export const tossBall = (x: number, lift: number): Ball => ({
  x,
  lift,
  vx: 0,
  vy: 0,
  turned: 0,
  held: false,
})

export function stepBall(ball: Ball, seconds: number, page: Page): Ball {
  if (ball.held) return { ...ball, x: inside(page, ball.x) }
  let { vx, vy } = ball
  const resting = ball.lift <= 0 && vy === 0
  if (!resting) vy -= gravity * seconds
  // Rolling slows it down; in the air it hardly does.
  vx *= Math.exp(-(resting ? 1.1 : 0.12) * seconds)
  if (resting && Math.abs(vx) < 9) vx = 0

  let lift = ball.lift + vy * seconds
  if (lift <= 0) {
    lift = 0
    vy = vy < -130 ? -vy * 0.7 : 0
  }
  const wanted = ball.x + vx * seconds
  const x = inside(page, wanted)
  if (x !== wanted) vx *= -0.72
  const around = Math.PI * ballSize * page.scale
  return {
    ...ball,
    x,
    lift,
    vx,
    vy,
    turned: ball.turned + (x - ball.x) / around,
  }
}

/** A hoof under it: away and up, never twice the same. */
export function kickBall(
  ball: Ball,
  way: -1 | 1,
  { scale }: Page,
  random: () => number = Math.random
): Ball {
  return {
    ...ball,
    vx: way * (620 + random() * 780) * scale,
    vy: (850 + random() * 850) * scale,
  }
}

export const dragBall = (
  ball: Ball,
  x: number,
  lift: number,
  page: Page
): Ball => ({
  ...ball,
  x: inside(page, x),
  lift: Math.max(0, lift),
  vx: 0,
  vy: 0,
  held: true,
})

export const throwBall = (ball: Ball, vx: number, vy: number): Ball => ({
  ...ball,
  vx: limit(vx, fastest),
  vy: limit(vy, fastest),
  held: false,
})
