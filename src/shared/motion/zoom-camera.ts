import { defaultShot } from "./presets"
import type { CameraSettings } from "./schema"
import type { TimedShot } from "./timeline"
import { zoomFocus, zoomLevel, type ZoomItem, type Zooms } from "./zooms"

/** The longest the camera takes to go in or out. */
export const maxZoomMoveMs = 2800

/**
 * How long the camera takes to go in or out: slow enough to follow, longer
 * for deeper zooms and longer pans.
 */
export function zoomMoveMs(from: CameraSettings, to: CameraSettings) {
  const zoom = Math.abs(Math.log(to.zoom / from.zoom))
  const pan =
    from.zoom > 1.01 && to.zoom > 1.01
      ? Math.hypot(to.focusX - from.focusX, to.focusY - from.focusY)
      : 0
  const ms = 1500 + 1000 * zoom + 700 * pan
  return Math.round(Math.min(maxZoomMoveMs, ms) / 50) * 50
}

/** Straight on and not zoomed: where it's focused makes no difference. */
const isPlain = (camera: CameraSettings) =>
  camera.zoom === 1 &&
  camera.tilt === 0 &&
  camera.turn === 0 &&
  camera.roll === 0

const glideTo = (
  atMs: number,
  transitionMs: number,
  camera: CameraSettings
): TimedShot => ({
  atMs,
  shot: { camera, transitionMs, easing: "glide", drift: 0 },
})

/** Zooms this close pan from one to the next instead of going out and in. */
const panGapMs = 400

/** Two cameras that look from the same side, however close they are. */
const sameAngle = (a: CameraSettings, b: CameraSettings) =>
  a.tilt === b.tilt && a.turn === b.turn && a.roll === b.roll

/**
 * Leaves out the shots that only push in (or out) during a zoom: the zoom
 * already decides how close the camera is. Two moves at once, each with
 * its own pace, are what makes a camera jerk.
 */
export function shotsBesideZooms(
  shots: TimedShot[],
  spans: { startMs: number; endMs: number }[]
): TimedShot[] {
  const kept: TimedShot[] = []
  for (const entry of [...shots].sort((a, b) => a.atMs - b.atMs)) {
    const during = spans.some(
      (span) =>
        // Set just before one, it would still be on its way when it starts.
        entry.atMs + entry.shot.transitionMs > span.startMs &&
        entry.atMs < span.endMs
    )
    const before = kept.at(-1)?.shot ?? defaultShot
    if (during && sameAngle(entry.shot.camera, before.camera)) continue
    kept.push(entry)
  }
  return kept
}

/**
 * The shots with the zooms in between, all in the ad's time: in at each
 * start, back to the shot at each end, one move at a time. During a zoom a
 * shot only changes the angle, and the camera turns as gently as it zooms.
 */
export function shotsWithZooms(
  shots: TimedShot[],
  zooms: Zooms | undefined,
  toAdMs: (footageMs: number) => number,
  /** Until when the opening move is still going. */
  introMs = 0
): TimedShot[] {
  if (!zooms?.enabled || zooms.items.length === 0) return shots
  const spans = zooms.items
    .map((item) => ({
      item,
      startMs: toAdMs(item.startMs),
      endMs: toAdMs(item.endMs),
    }))
    // Cut out of the clip, or nearly.
    .filter((span) => span.endMs - span.startMs >= 300)
    .sort((a, b) => a.startMs - b.startMs)
  const ordered = shotsBesideZooms(shots, spans)

  const baseAt = (ms: number) =>
    ordered.findLast((entry) => entry.atMs <= ms)?.shot ?? defaultShot
  /** Whether a shot is still getting into place. */
  const moving = (ms: number) => {
    if (ms < introMs) return true
    const shot = ordered.findLast((entry) => entry.atMs <= ms)
    return shot !== undefined && ms - shot.atMs < shot.shot.transitionMs * 1.5
  }
  const into = (
    camera: CameraSettings,
    item: ZoomItem,
    least = camera.zoom
  ): CameraSettings => {
    const zoom = Math.max(least, zoomLevel(item, zooms.strength))
    return {
      ...camera,
      zoom,
      focusX: zoomFocus(item.x, zoom),
      focusY: zoomFocus(item.y, zoom),
    }
  }

  const result: TimedShot[] = []
  let covered = -Infinity
  /** When the camera is back out of the last zoom. */
  let restsMs = -Infinity
  spans.forEach((span, index) => {
    const { item, startMs, endMs } = span
    const previous = spans[index - 1]
    const base = baseAt(startMs).camera
    const pans = previous !== undefined && startMs - previous.endMs <= panGapMs
    const from = pans ? into(base, previous.item) : base
    // Shots set while the camera goes in turn it on the way.
    const inMs = zoomMoveMs(from, into(base, item))
    const inside = ordered.filter((e) => e.atMs >= startMs && e.atMs < endMs)
    const onTheWay = inside.findLast((e) => e.atMs < startMs + inMs)
    const camera = into(onTheWay?.shot.camera ?? base, item, base.zoom)
    result.push(...ordered.filter((e) => e.atMs > covered && e.atMs < startMs))
    // Aim first, while it can't be seen: then the zoom goes straight to
    // its place instead of drifting across the screen on the way.
    if (!pans && isPlain(base) && startMs >= restsMs && !moving(startMs)) {
      result.push(
        glideTo(startMs, 0, {
          ...base,
          focusX: camera.focusX,
          focusY: camera.focusY,
        })
      )
    }
    result.push(glideTo(startMs, inMs, camera))
    let current = camera
    for (const entry of inside) {
      if (entry.atMs < startMs + inMs) continue
      current = into(entry.shot.camera, item, base.zoom)
      result.push(glideTo(entry.atMs, zoomMoveMs(current, current), current))
    }
    covered = endMs
    const next = spans[index + 1]
    if (next && next.startMs - endMs <= panGapMs) return
    // A shot set while the camera comes back: straight to that one.
    const outMs = zoomMoveMs(current, baseAt(endMs).camera)
    const until = Math.min(endMs + outMs, next ? next.startMs : Infinity)
    const after = ordered.findLast((e) => e.atMs > endMs && e.atMs < until)
    const back = after?.shot ?? baseAt(endMs)
    if (after) covered = after.atMs
    const transitionMs = zoomMoveMs(current, back.camera)
    restsMs = endMs + transitionMs
    result.push({
      atMs: endMs,
      shot: {
        ...back,
        // Straight back out of the same place, too.
        camera: isPlain(back.camera)
          ? { ...back.camera, focusX: current.focusX, focusY: current.focusY }
          : back.camera,
        transitionMs,
        easing: "glide",
      },
    })
  })
  result.push(...ordered.filter((entry) => entry.atMs > covered))
  return result
}
