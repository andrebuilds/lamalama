// What the llama does: a small state machine with no drawing in it. Lengths
// are in the sprites' own pixels times `scale`; x is the middle of the body.
import { clips, type ClipName } from "./clips"

export type World = {
  /** Room to walk in, in px. */
  width: number
  /** Shown size over the size the frames were drawn at. */
  scale: number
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
  | "held"
  | "leave"
  | "gone"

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
}

type Random = () => number

const gravity = 2600
/** Ground covered in a second of walking, in the frames' pixels. */
const pace = 109
const homePace = 2.2
const grazeSeconds = 4.6
/** From the middle of the body to the nose, when it's in the grass. */
const reach = 251
/** Half of what it takes up, standing. */
const half = 175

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

/** Standing with nothing to do: home, cuddles, or a rest before what's next. */
function settle(llama: Llama, world: World, random: Random): Llama {
  if (llama.goingHome) {
    const way = llama.x < world.width / 2 ? -1 : 1
    return setOff({ ...llama, goal: null }, "leave", way)
  }
  if (llama.cuddles > 0) return enter(llama, "pet-in")
  return { ...enter(llama, "idle"), goal: null, rest: 1.4 + random() * 2.6 }
}

function decide(llama: Llama, world: World, random: Random): Llama {
  const { scale } = world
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
      if (llama.goingHome || llama.cuddles > 0) {
        return settle(llama, world, random)
      }
      llama = { ...llama, x: inside(world, llama.x) }
      return llama.time < llama.rest ? llama : decide(llama, world, random)
    case "walk": {
      if (llama.goingHome || llama.cuddles > 0 || llama.goal === null) {
        return settle(llama, world, random)
      }
      const x = llama.x + llama.facing * pace * world.scale * seconds
      const there = (llama.goal - x) * llama.facing <= 0
      if (!there) return { ...llama, x }
      llama = { ...llama, x: llama.goal }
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
      if (done >= 1 || llama.goingHome || llama.cuddles > 0) {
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
    ((mode === "walk" || mode === "turn") && llama.goal !== null) ||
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

export function liftLlama(llama: Llama): Llama {
  if (llama.mode === "gone" || llama.mode === "leave") return llama
  return { ...enter(llama, "held"), cuddles: 0, speed: 0, goal: null }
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
      return loop("walk")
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
    case "idle":
    case "gone":
      return loop("idle")
  }
}

export const isGrazing = (llama: Llama) => llama.mode.startsWith("graze")
