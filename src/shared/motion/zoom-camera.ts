import { defaultShot } from "./presets"
import type { CameraSettings } from "./schema"
import { moveDurationMs, type TimedShot } from "./timeline"
import { zoomFocus, zoomLevel, type ZoomItem, type Zooms } from "./zooms"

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
  toAdMs: (footageMs: number) => number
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
  spans.forEach((span, index) => {
    const { item, startMs, endMs } = span
    const previous = spans[index - 1]
    const base = baseAt(startMs).camera
    const from =
      previous && startMs - previous.endMs <= panGapMs
        ? into(base, previous.item)
        : base
    const camera = into(base, item)
    result.push(
      ...ordered.filter((e) => e.atMs > covered && e.atMs < startMs),
      {
        atMs: startMs,
        shot: {
          camera,
          transitionMs: moveDurationMs(from, camera),
          easing: "smooth",
          drift: 0,
        },
      }
    )
    for (const entry of ordered) {
      if (entry.atMs < startMs || entry.atMs >= endMs) continue
      result.push({
        atMs: entry.atMs,
        shot: { ...entry.shot, camera: into(entry.shot.camera, item) },
      })
    }
    covered = endMs
    const next = spans[index + 1]
    if (next && next.startMs - endMs <= panGapMs) return
    const back = baseAt(endMs)
    result.push({
      atMs: endMs,
      shot: {
        ...back,
        transitionMs: moveDurationMs(into(back.camera, item), back.camera),
        easing: "smooth",
      },
    })
  })
  result.push(...ordered.filter((entry) => entry.atMs > covered))
  return result
}
