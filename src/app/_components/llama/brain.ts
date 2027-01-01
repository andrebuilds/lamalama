// What the llama does: a small state machine with no drawing in it. Lengths
// are in the sprites' own pixels times `scale`; x is the middle of the body.
import { clips, type ClipName } from "./clips"

export type World = {
  /** Room to walk in, in px. */
  width: number
  /** Shown size over the size the frames were drawn at. */
  scale: number
  /** The ball, when there is one. */
  ball?: { x: number; lift: number; held: boolean } | null
  /** Someone is choosing from its menu: it stands and waits. */
  waiting?: boolean
}

export type Mode =
  | "fall"
  | "land"
  | "idle"
  | "walk"
  | "turn"
  | "graze-down"
  | "graze"
  | "graze-up"
  | "pet-in"
  | "pet"
  | "pet-out"
  | "kick"
  | "jump"
  | "dance-in"
  | "dance"
  | "dance-out"
  | "sleep-in"
  | "sleep"
  | "sleep-out"
  | "held"
  | "leave"
  | "gone"

/** What it can be asked to do. */
export type Wish = "jump" | "dance" | "sleep" | "wake" | "play"

export type Tuft = {
  x: number
  /** 0 to 1, coming out of the ground (and going back once eaten). */
  grown: number
  /** 0 to 3: how much of it is gone. */
  bites: number
}

export type Llama = {
  mode: Mode
  /** Seconds in this mode. */
  time: number
  /** How long an idle spell lasts. */
  rest: number
  x: number
  /** Height above the ground, in px. */
  lift: number
  /** Falling speed, px/s. */
  speed: number
  /** The frames look left; 1 means mirrored. */
  facing: -1 | 1
  goal: number | null
  /** What it does once it has turned round. */
  next: "walk" | "leave"
  tuft: Tuft | null
  /** Seconds of cuddles left. */
  cuddles: number
  /** It has been sent home, and goes as soon as it has its feet down. */
  goingHome: boolean
  /** Asked for, and not started yet. */
  wish: Exclude<Wish, "wake"> | null
  /** Jumps left in this go. */
  hops: number
  /** On its way to the ball, stepping aside to have room to kick it, or
   * waiting for it to come down. */
  playing: "to" | "aside" | "wait" | null
}

type Random = () => number

const gravity = 2600
/** Ground covered in a second of walking, in the frames' pixels. */
const pace = 109
const homePace = 2.2
const grazeSeconds = 4.6
/** From the middle of the body to the nose, when it's in the grass. */
const reach = 213
/** Half of what it takes up, standing. */
const half = 175
/** From the middle of the body to a ball it's about to kick. */
const kickReach = 180
/** The moment of the kick when the hoof is on the ball, 0 to 1. */
const contact = 0.5
/** Off the ground, in a jump, 0 to 1 (as in art/llama/anim.py). */
const air = { from: 0.26, to: 0.76 }
const danceSeconds = 8
const sleepSeconds = 22
/** It trots after a ball. */
const chasePace = 1.7

const clipLength = (name: ClipName) => clips[name].frames / clips[name].fps

export function startLlama(
  world: World,
  height: number,
  random: Random = Math.random
): Llama {
  return {
    mode: "fall",
    time: 0,
    rest: 0,
    x: inside(world, world.width * (0.3 + random() * 0.45)),
    lift: height,
    speed: 0,
    facing: random() < 0.5 ? -1 : 1,
    goal: null,
    next: "walk",
    tuft: null,
    cuddles: 0,
    goingHome: false,
    wish: null,
    hops: 0,
    playing: null,
  }
}

/** Keeps it all on the page; in the middle when there's no room. */
function inside(world: World, x: number) {
  const margin = half * world.scale
  if (world.width <= margin * 2) return world.width / 2
  return Math.min(world.width - margin, Math.max(margin, x))
}

const enter = (llama: Llama, mode: Mode): Llama => ({ ...llama, mode, time: 0 })

/** Sets off that way, turning round first if it's looking the other way. */
const setOff = (llama: Llama, next: Llama["next"], way: -1 | 1): Llama =>
  way === llama.facing ? enter(llama, next) : { ...enter(llama, "turn"), next }

const wishes = { jump: "jump", dance: "dance-in", sleep: "sleep-in" } as const

/** Something it should stop walking, resting or eating for. */
const called = (llama: Llama) =>
  llama.goingHome || llama.cuddles > 0 || llama.wish !== null

/** Standing: home, cuddles, what it was asked for, or a rest before what's next. */
function settle(llama: Llama, world: World, random: Random): Llama {
  llama = { ...llama, goal: null, playing: null }
  if (llama.goingHome) {
    return setOff(llama, "leave", llama.x < world.width / 2 ? -1 : 1)
  }
  if (llama.cuddles > 0) return enter(llama, "pet-in")
  if (llama.wish === "play") {
    const ready = { ...llama, wish: null }
    return world.ball
      ? chase(ready, world)
      : { ...enter(ready, "idle"), rest: 1 }
  }
  if (llama.wish) {
    const hops = llama.wish === "jump" ? 2 : 0
    return { ...enter(llama, wishes[llama.wish]), wish: null, hops }
  }
  const rest = world.ball ? 0.3 + random() * 0.7 : 1.4 + random() * 2.6
  return { ...enter(llama, "idle"), rest }
}

const kick = (llama: Llama): Llama => ({
  ...enter(llama, "kick"),
  goal: null,
  playing: null,
})

/** Where it can stand to kick a ball that's there. */
const spotsAround = (x: number, world: World) =>
  [x - kickReach * world.scale, x + kickReach * world.scale].filter(
    (spot) => inside(world, spot) === spot
  )

/** Up to the ball, or away from it when it's too close to kick. */
function chase(llama: Llama, world: World): Llama {
  const ball = world.ball!
  const need = kickReach * world.scale
  const away = ball.x - llama.x
  const distance = Math.abs(away)
  const side = away === 0 ? llama.facing : away < 0 ? -1 : 1
  const goal = inside(world, ball.x - side * need)
  if (distance > need * 1.12 && Math.abs(goal - llama.x) > 2) {
    return setOff({ ...llama, goal, playing: "to" }, "walk", side)
  }
  if (distance < need * 0.8) {
    // Where there's room to step back from it. On a page with no such place,
    // it kicks from right here.
    const spot = spotsAround(ball.x, world).sort(
      (a, b) => Math.abs(a - llama.x) - Math.abs(b - llama.x)
    )[0]
    if (spot !== undefined) {
      const way = spot < llama.x ? -1 : 1
      return setOff({ ...llama, goal: spot, playing: "aside" }, "walk", way)
    }
  }
  if (side !== llama.facing) {
    return setOff({ ...llama, goal: llama.x, playing: "aside" }, "walk", side)
  }
  if (!ball.held && ball.lift < 90 * world.scale) return kick(llama)
  // It's in the air, or in your hand: wait for it.
  const time = llama.mode === "idle" ? llama.time : 0
  return { ...llama, mode: "idle", time, rest: time + 0.1, playing: "wait" }
}

function decide(llama: Llama, world: World, random: Random): Llama {
  const { scale } = world
  if (world.ball && random() < 0.9) return chase(llama, world)
  const mood = random()
  if (mood < 0.45) {
    // A snack: grass a few steps ahead, on the side with room for it.
    const steps = (reach + 90 + random() * 160) * scale
    const sides = ([llama.facing, -llama.facing] as (1 | -1)[]).filter(
      (side) => {
        const x = llama.x + side * steps
        return x > 40 * scale && x < world.width - 40 * scale
      }
    )
    const side = sides[0]
    if (side) {
      const x = llama.x + side * steps
      const goal = x - side * reach * scale
      const tuft = { x, grown: 0, bites: 0 }
      return setOff({ ...llama, goal, tuft }, "walk", side)
    }
  }
  const goal = inside(world, world.width * random())
  if (mood > 0.88 || Math.abs(goal - llama.x) < 60 * scale) {
    return settle(llama, world, random)
  }
  return setOff({ ...llama, goal }, "walk", goal < llama.x ? -1 : 1)
}

export function stepLlama(
  before: Llama,
  seconds: number,
  world: World,
  random: Random = Math.random
): Llama {
  let llama: Llama = {
    ...before,
    time: before.time + seconds,
    cuddles: Math.max(0, before.cuddles - seconds),
    tuft: growTuft(before, seconds),
  }

  switch (llama.mode) {
    case "fall": {
      const speed = llama.speed + gravity * seconds
      const lift = llama.lift - speed * seconds
      llama = { ...llama, speed, lift }
      return lift > 0 ? llama : { ...enter(llama, "land"), lift: 0, speed: 0 }
    }
    case "land":
      return llama.time < clipLength("land")
        ? llama
        : settle(llama, world, random)
    case "idle":
      if (called(llama)) {
        return settle(llama, world, random)
      }
      llama = { ...llama, x: inside(world, llama.x) }
      if (world.waiting || llama.time < llama.rest) return llama
      return llama.playing && world.ball
        ? chase(llama, world)
        : decide({ ...llama, playing: null }, world, random)
    case "walk": {
      const { ball } = world
      if (
        called(llama) ||
        world.waiting ||
        llama.goal === null ||
        (llama.playing && !ball)
      ) {
        return settle(llama, world, random)
      }
      if (llama.playing === "to") {
        // The ball doesn't wait: go where it is now.
        const near = ball!.x - llama.facing * kickReach * world.scale
        llama = { ...llama, goal: inside(world, near) }
      }
      const speed = pace * (llama.playing ? chasePace : 1) * world.scale
      const x = llama.x + llama.facing * speed * seconds
      const there = (llama.goal! - x) * llama.facing <= 0
      if (!there) return { ...llama, x }
      if (llama.playing === "to") return chase(llama, world)
      llama = { ...llama, x: inside(world, llama.goal!) }
      if (llama.playing) return chase(llama, world)
      return llama.tuft && llama.tuft.grown > 0
        ? enter(llama, "graze-down")
        : settle(llama, world, random)
    }
    case "turn":
      return llama.time < clipLength("turn")
        ? llama
        : {
            ...enter(llama, llama.next),
            facing: llama.facing === 1 ? -1 : 1,
          }
    case "graze-down":
      return llama.time < clipLength("graze-down")
        ? llama
        : enter(llama, "graze")
    case "graze": {
      const done = llama.time / grazeSeconds
      if (done >= 1 || called(llama)) {
        return enter(llama, "graze-up")
      }
      const tuft = llama.tuft && {
        ...llama.tuft,
        bites: Math.min(3, Math.floor(done * 4)),
      }
      return { ...llama, tuft }
    }
    case "graze-up":
      return llama.time < clipLength("graze-down")
        ? llama
        : settle(llama, world, random)
    case "pet-in":
      return llama.time < clipLength("pet-in") ? llama : enter(llama, "pet")
    case "pet":
      return llama.cuddles > 0 && !llama.goingHome
        ? llama
        : enter(llama, "pet-out")
    case "pet-out":
      return llama.time < clipLength("pet-in")
        ? llama
        : settle(llama, world, random)
    case "kick":
      return llama.time < clipLength("kick")
        ? llama
        : settle(llama, world, random)
    case "jump": {
      const whole = clipLength("jump")
      if (llama.time >= whole) {
        const hops = llama.hops - 1
        return hops > 0 && !llama.goingHome
          ? { ...enter(llama, "jump"), lift: 0, hops }
          : settle({ ...llama, lift: 0, hops: 0 }, world, random)
      }
      const up = (llama.time / whole - air.from) / (air.to - air.from)
      const flight = (air.to - air.from) * whole
      const top = (gravity * flight * flight) / 8
      const lift = up > 0 && up < 1 ? 4 * up * (1 - up) * top : 0
      return { ...llama, lift }
    }
    case "dance-in":
      return llama.time < clipLength("dance-in") ? llama : enter(llama, "dance")
    case "dance": {
      // It ends where a bar does, to straighten up from there.
      const bar = clipLength("dance")
      const bars = called(llama)
        ? Math.ceil((llama.time - seconds) / bar)
        : Math.round(danceSeconds / bar)
      return llama.time < bars * bar ? llama : enter(llama, "dance-out")
    }
    case "dance-out":
      return llama.time < clipLength("dance-in")
        ? llama
        : settle(llama, world, random)
    case "sleep-in":
      return llama.time < clipLength("sleep-in") ? llama : enter(llama, "sleep")
    case "sleep":
      return llama.time < sleepSeconds && !called(llama)
        ? llama
        : enter(llama, "sleep-out")
    case "sleep-out":
      return llama.time < clipLength("sleep-in")
        ? llama
        : settle(llama, world, random)
    case "leave": {
      const x = llama.x + llama.facing * pace * homePace * world.scale * seconds
      const out = 320 * world.scale
      return x < -out || x > world.width + out
        ? enter({ ...llama, x }, "gone")
        : { ...llama, x }
    }
    case "held":
    case "gone":
      return llama
  }
}

/** Comes up while it's wanted, and goes back into the ground after. */
function growTuft(llama: Llama, seconds: number): Tuft | null {
  const { tuft, mode } = llama
  if (!tuft) return null
  const wanted =
    ((mode === "walk" || mode === "turn") &&
      llama.goal !== null &&
      !llama.playing) ||
    mode === "graze-down" ||
    mode === "graze"
  const grown = tuft.grown + (wanted ? 1.6 : -2.2) * seconds
  return grown <= 0 && !wanted
    ? null
    : { ...tuft, grown: Math.min(1, Math.max(0.01, grown)) }
}

/** A stroke of the pointer, a tap, or Enter. */
export function petLlama(llama: Llama, seconds = 1.6): Llama {
  if (["held", "fall", "leave", "gone"].includes(llama.mode)) return llama
  return { ...llama, cuddles: Math.max(llama.cuddles, seconds) }
}

/** A pointer moving over it is a stroke, unless it's busy with something. */
export function strokeLlama(llama: Llama): Llama {
  const free = ["idle", "walk", "graze", "pet-in", "pet", "pet-out"]
  return free.includes(llama.mode) && !llama.wish && !llama.playing
    ? petLlama(llama)
    : llama
}

/** From its menu. */
export function askLlama(llama: Llama, wish: Wish): Llama {
  if (["leave", "gone"].includes(llama.mode) || llama.goingHome) return llama
  if (wish !== "wake") return { ...llama, wish, cuddles: 0 }
  return llama.mode === "sleep" ? enter(llama, "sleep-out") : llama
}

/** The hoof has just met the ball, between these two moments. */
export function hasKicked(before: Llama, now: Llama, world: World): boolean {
  const moment = contact * clipLength("kick")
  const { ball } = world
  if (now.mode !== "kick" || before.time >= moment || now.time < moment) {
    return false
  }
  if (!ball || ball.held || ball.lift > 170 * world.scale) return false
  const ahead = (ball.x - now.x) * now.facing
  const reach = kickReach * world.scale
  const cramped = spotsAround(ball.x, world).length === 0
  return ahead > (cramped ? -1 : 0.3) * reach && ahead < 1.5 * reach
}

export function liftLlama(llama: Llama): Llama {
  if (llama.mode === "gone" || llama.mode === "leave") return llama
  return {
    ...enter(llama, "held"),
    cuddles: 0,
    speed: 0,
    goal: null,
    playing: null,
    wish: null,
  }
}

export function dragLlama(
  llama: Llama,
  x: number,
  lift: number,
  world: World
): Llama {
  if (llama.mode !== "held") return llama
  return { ...llama, x: inside(world, x), lift: Math.max(0, lift) }
}

export function dropLlama(llama: Llama): Llama {
  return llama.mode === "held" ? { ...enter(llama, "fall"), speed: 0 } : llama
}

export function sendLlamaHome(llama: Llama): Llama {
  return { ...dropLlama(llama), goingHome: true, cuddles: 0 }
}

/** The picture for this moment. */
export function llamaFrame(llama: Llama): { clip: ClipName; frame: number } {
  const { mode, time } = llama
  const once = (clip: ClipName, backwards = false) => {
    const last = clips[clip].frames - 1
    const frame = Math.min(last, Math.floor(time * clips[clip].fps))
    return { clip, frame: backwards ? last - frame : frame }
  }
  const loop = (clip: ClipName, speed = 1) => ({
    clip,
    frame: Math.floor(time * clips[clip].fps * speed) % clips[clip].frames,
  })
  switch (mode) {
    case "fall":
    case "held":
      return loop("fall")
    case "land":
      return once("land")
    case "turn":
      return once("turn")
    case "walk":
      return loop("walk", llama.playing ? chasePace : 1)
    case "leave":
      return loop("walk", homePace)
    case "graze-down":
      return once("graze-down")
    case "graze":
      return loop("graze")
    case "graze-up":
      return once("graze-down", true)
    case "pet-in":
      return once("pet-in")
    case "pet":
      return loop("pet")
    case "pet-out":
      return once("pet-in", true)
    case "kick":
      return once("kick")
    case "jump":
      return once("jump")
    case "dance-in":
      return once("dance-in")
    case "dance":
      return loop("dance")
    case "dance-out":
      return once("dance-in", true)
    case "sleep-in":
      return once("sleep-in")
    case "sleep":
      return loop("sleep")
    case "sleep-out":
      return once("sleep-in", true)
    case "idle":
    case "gone":
      return loop("idle")
  }
}

export const isGrazing = (llama: Llama) => llama.mode.startsWith("graze")

export const isLying = (llama: Llama) => llama.mode.startsWith("sleep")
