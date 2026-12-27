import { z } from "zod"

/**
 * The webcam bubble: the recorder's camera file, drawn over the stage. It
 * stays where it is while the shot moves; cuts and speed apply to it as
 * they do to the footage. Optional in the presentation, so clips saved
 * without one stay exactly as they were.
 */
export const webcamShapes = ["circle", "rounded"] as const
export type WebcamShape = (typeof webcamShapes)[number]

export const webcamPositions = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
] as const
export type WebcamPosition = (typeof webcamPositions)[number]

export const webcamLimits = {
  /** The bubble's side, as a fraction of the stage's short side. */
  size: { min: 0.12, max: 0.4 },
  hidden: 20,
} as const

export const webcamSchema = z.object({
  shown: z.boolean(),
  shape: z.enum(webcamShapes),
  position: z.enum(webcamPositions),
  size: z.number().min(webcamLimits.size.min).max(webcamLimits.size.max),
  /** As in a mirror, which is how people expect to see themselves. */
  mirrored: z.boolean(),
  /** Smaller while the shot is zoomed in, to leave room for it. */
  shrinkOnZoom: z.boolean(),
  /** Stretches of the footage (ms) without the bubble. */
  hidden: z
    .array(
      z
        .object({
          startMs: z.number().int().min(0),
          endMs: z.number().int().min(0),
        })
        .refine((range) => range.endMs > range.startMs)
    )
    .max(webcamLimits.hidden),
})
export type WebcamSettings = z.output<typeof webcamSchema>

export const defaultWebcam: WebcamSettings = {
  shown: true,
  shape: "circle",
  position: "bottom-right",
  size: 0.26,
  mirrored: true,
  shrinkOnZoom: true,
  hidden: [],
}

/** How long the bubble takes to come and go around a hidden stretch. */
export const webcamFadeMs = 250
/** Its size at a full zoom, when it shrinks. */
const smallest = 0.65
/** The zoom at which it's smallest. */
const fullZoom = 2
/** Space to the stage's edges, as a fraction of its short side. */
const margin = 0.04

/**
 * How much of the bubble shows at a moment of the footage, 0–1: it leaves
 * for hidden stretches, and for good when the camera's file ends (it was
 * unplugged), rather than freezing on the last frame.
 */
export function webcamPresence(
  webcam: WebcamSettings,
  sourceMs: number,
  input: { cameraMs: number; durationMs: number }
) {
  if (!webcam.shown) return 0
  const gone =
    input.cameraMs < input.durationMs - 500
      ? [{ startMs: input.cameraMs, endMs: Number.POSITIVE_INFINITY }]
      : []
  return [...webcam.hidden, ...gone].reduce((presence, range) => {
    // At the clip's very start there is nothing to fade out from.
    const before = range.startMs <= 0 ? -1 : range.startMs - sourceMs
    const after = sourceMs - range.endMs
    const away = Math.max(before, after)
    return Math.min(presence, Math.max(0, Math.min(1, away / webcamFadeMs)))
  }, 1)
}

/** The bubble's box on the stage (px), for a camera zoom. */
export function webcamBox(
  webcam: WebcamSettings,
  input: { width: number; height: number; zoom: number }
) {
  const short = Math.min(input.width, input.height)
  const zoomed = Math.min(1, Math.max(0, (input.zoom - 1) / (fullZoom - 1)))
  const size =
    webcam.size *
    short *
    (webcam.shrinkOnZoom ? 1 - (1 - smallest) * zoomed : 1)
  const gap = margin * short
  const [vertical, horizontal] = webcam.position.split("-")
  return {
    size,
    left: horizontal === "left" ? gap : input.width - gap - size,
    top: vertical === "top" ? gap : input.height - gap - size,
  }
}

/** Hides the bubble from `startMs` to `endMs`, joining stretches that meet. */
export function hideWebcam(
  webcam: WebcamSettings,
  startMs: number,
  endMs: number
): WebcamSettings {
  const range = { startMs: Math.round(startMs), endMs: Math.round(endMs) }
  if (range.endMs <= range.startMs) return webcam
  const hidden: WebcamSettings["hidden"] = []
  for (const next of [...webcam.hidden, range].sort(
    (a, b) => a.startMs - b.startMs
  )) {
    const last = hidden.at(-1)
    if (last && next.startMs <= last.endMs) {
      last.endMs = Math.max(last.endMs, next.endMs)
    } else {
      hidden.push({ ...next })
    }
  }
  return hidden.length > webcamLimits.hidden ? webcam : { ...webcam, hidden }
}
