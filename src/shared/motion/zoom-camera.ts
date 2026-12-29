import { defaultShot } from "./presets"
import type { CameraSettings } from "./schema"
import type { TimedShot } from "./timeline"
import { zoomFocus, zoomLevel, type ZoomItem, type Zooms } from "./zooms"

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
  const ms = 1200 + 1000 * zoom + 700 * pan
  return Math.round(Math.min(2400, ms) / 50) * 50
}

/** Straight on and not zoomed: where it's focused makes no difference. */
const isPlain = (camera: CameraSettings) =>
  camera.zoom === 1 &&
  camera.tilt === 0 &&
  camera.turn === 0 &&
  camera.roll === 0

/** Zooms this close pan from one to the next instead of going out and in. */
const panGapMs = 400

/**
 * The shots with the zooms in between, all in the ad's time: in at each
 * start, back to the shot at each end. A shot set during a zoom changes
 * the angle and leaves the zoom where it is.
 */
export function shotsWithZooms(
  shots: TimedShot[],
  zooms: Zooms | undefined,
  toAdMs: (footageMs: number) => number,
  /** Until when the opening move is still going. */
  introMs = 0
): TimedShot[] {
  if (!zooms?.enabled || zooms.items.length === 0) return shots
  const ordered = [...shots].sort((a, b) => a.atMs - b.atMs)
  const spans = zooms.items
    .map((item) => ({
      item,
      startMs: toAdMs(item.startMs),
      endMs: toAdMs(item.endMs),
    }))
    // Cut out of the clip, or nearly.
    .filter((span) => span.endMs - span.startMs >= 300)
    .sort((a, b) => a.startMs - b.startMs)

  const baseAt = (ms: number) =>
    ordered.findLast((entry) => entry.atMs <= ms)?.shot ?? defaultShot
  /** Whether a shot is still getting into place. */
  const moving = (ms: number) => {
    if (ms < introMs) return true
    const shot = ordered.findLast((entry) => entry.atMs <= ms)
    return shot !== undefined && ms - shot.atMs < shot.shot.transitionMs * 1.5
  }
  const into = (camera: CameraSettings, item: ZoomItem): CameraSettings => {
    const zoom = Math.max(camera.zoom, zoomLevel(item, zooms.strength))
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
    const camera = into(base, item)
    result.push(...ordered.filter((e) => e.atMs > covered && e.atMs < startMs))
    // Aim first, while it can't be seen: then the zoom goes straight to
    // its place instead of drifting across the screen on the way.
    if (!pans && isPlain(base) && startMs >= restsMs && !moving(startMs)) {
      result.push({
        atMs: startMs,
        shot: {
          camera: { ...base, focusX: camera.focusX, focusY: camera.focusY },
          transitionMs: 0,
          easing: "glide",
          drift: 0,
        },
      })
    }
    result.push({
      atMs: startMs,
      shot: {
        camera,
        transitionMs: zoomMoveMs(from, camera),
        easing: "glide",
        drift: 0,
      },
    })
    let current = camera
    for (const entry of ordered) {
      if (entry.atMs < startMs || entry.atMs >= endMs) continue
      current = into(entry.shot.camera, item)
      result.push({
        atMs: entry.atMs,
        shot: { ...entry.shot, camera: current },
      })
    }
    covered = endMs
    const next = spans[index + 1]
    if (next && next.startMs - endMs <= panGapMs) return
    const back = baseAt(endMs)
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
