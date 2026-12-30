import type { ZoomItem } from "@/shared/motion"

import {
  centerOf,
  changedPlaces,
  detailIn,
  distance,
  frameAt,
  trackCursor,
  type Box,
  type CursorTrack,
  type Frames,
  type Point,
} from "./cursor-track"

/**
 * Finds where the camera should zoom in a screen recording: where people
 * click. A website can't read clicks in another tab or app, so they are
 * worked out from the picture: the cursor comes to rest, and then
 * something happens. A new page zooms on the cursor; a menu, a dialog or
 * text being typed zooms on that. Pure: works on small grayscale frames.
 *
 * It would rather miss one than zoom on nothing: what lights up under a
 * moving cursor, scrolling, and things that close don't count.
 */
export const zoomRules = {
  /** Long side of the frames, in pixels: enough to see the cursor. */
  gridLong: 480,
  /** Brightness change (0–255) that counts; dark apps have less contrast. */
  pixelThreshold: 18,
  darkThreshold: 9,
  /** Below this average brightness an app is dark. */
  darkBelow: 80,
  /** How far apart in time two frames are compared for what stays. */
  spanMs: 600,
  /**
   * Share of the frame's pixels an action leaves changed once it's over.
   * A cursor that passed leaves none; one that rests there, fewer.
   */
  minPixels: 0.0006,
  /** Under a moving cursor, only something this much bigger counts. */
  hoverFactor: 5,
  /** Typing goes on for at least this long. */
  typingMs: 800,
  /** How far back a closing menu or message is compared. */
  lookBackMs: 12_000,
  /** How long a zoom waits for the thing it shows to close. */
  waitMs: 5000,
  /** A page that changes again this soon is still loading, not clicked. */
  loadMs: 1200,
  /** The cursor's last move before a click is no older than this. */
  restMs: 8000,
  /** The largest box worth zooming into, on its longer side. */
  maxSide: 0.5,
  /** Changes this close in time, in the same place, are one action. */
  joinMs: 1600,
  /** Nothing before this: people are still getting ready. */
  settleMs: 1200,
  /** The camera leaves this long before the click, to be there for it. */
  leadMs: 1700,
  /** And stays this long after its last change. */
  holdMs: 1800,
  /** Long enough to go in, look, and not feel like a bounce. */
  minMs: 3000,
  maxMs: 15_000,
  /** With less time than this between two zooms, the camera pans across. */
  panMs: 3000,
  /** Nothing starts this close to the end. */
  tailMs: 1000,
  maxZooms: 60,
} as const

const R = zoomRules

/** Samples (inclusive) and place of something that happened. */
type Action = { first: number; last: number; box: Box }

const union = (a: Box, b: Box): Box => ({
  x0: Math.min(a.x0, b.x0),
  y0: Math.min(a.y0, b.y0),
  x1: Math.max(a.x1, b.x1),
  y1: Math.max(a.y1, b.y1),
})
const touches = (a: Box, b: Box, margin: number) =>
  a.x0 - margin < b.x1 &&
  b.x0 - margin < a.x1 &&
  a.y0 - margin < b.y1 &&
  b.y0 - margin < a.y1
const around = ({ x, y }: Point): Box => ({
  x0: Math.max(0, x - 0.02),
  y0: Math.max(0, y - 0.02),
  x1: Math.min(1, x + 0.02),
  y1: Math.min(1, y + 0.02),
})
const areaOf = (box: Box) => (box.x1 - box.x0) * (box.y1 - box.y0)
const sideOf = (box: Box) => Math.max(box.x1 - box.x0, box.y1 - box.y0)

/** Frame size to look at: long side `gridLong`, even sides, same shape. */
export function zoomGrid(width: number, height: number) {
  const scale = R.gridLong / Math.max(width, height)
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2)
  return { w: even(width), h: even(height) }
}

/** Every zoom worth making, in time order; none overlap. */
export function findZooms(frames: Frames, durationMs: number): ZoomItem[] {
  const { data, w, h, sampleMs } = frames
  const threshold = isDark(data) ? R.darkThreshold : R.pixelThreshold
  const track = trackCursor(frames, threshold)
  const { opened, closed } = localActions(frames, track, threshold)
  const actions = [...pageClicks(frames, track, threshold), ...opened].sort(
    (a, b) => a.first - b.first
  )
  const scrolls = track.scroll.flatMap((scroll, i) => (scroll ? [i] : []))
  return toZooms(
    actions.map((action) => withCursor(action, track, w / h)),
    closed,
    scrolls,
    sampleMs,
    durationMs
  )
}

/** Where the cursor is when a sample comes, if it got there lately. */
function cursorAt(track: CursorTrack, sample: number, sampleMs: number) {
  const point = track.at[sample - 1]
  if (!point) return null
  const lastMove = track.moved.lastIndexOf(true, sample - 1)
  return (sample - lastMove) * sampleMs <= R.restMs ? point : null
}

/** New pages the cursor clicked for, and dialogs. */
function pageClicks(
  frames: Frames,
  track: CursorTrack,
  threshold: number
): Action[] {
  const load = Math.round(R.loadMs / frames.sampleMs)
  const span = spanFor(frames.sampleMs)
  const clicks: Action[] = []
  track.page.forEach((page, i) => {
    if (!page || track.scroll[i]) return
    if (track.page.slice(Math.max(0, i - load), i).includes(true)) return
    const dialog = dialogIn(
      frameAt(frames, i - 1),
      frameAt(frames, i + span - 1),
      frames,
      threshold
    )
    const cursor = cursorAt(track, i, frames.sampleMs)
    if (dialog) clicks.push({ first: i, last: i, box: dialog })
    else if (cursor) clicks.push({ first: i, last: i, box: around(cursor) })
  })
  return clicks
}

/** An action shows the cursor that made it too, when it's close by. */
function withCursor(action: Action, track: CursorTrack, aspect: number) {
  const cursor = track.at[action.first - 1]
  if (!cursor) return action
  const both = union(action.box, around(cursor))
  const close = distance(centerOf(action.box), cursor) < 0.3
  const fits = sideOf(both) <= R.maxSide * Math.max(1, aspect / 2)
  return close && fits ? { ...action, box: both } : action
}

/** Samples between two compared frames. */
const spanFor = (sampleMs: number) =>
  Math.max(1, Math.round(R.spanMs / sampleMs))

/** What opens, fills in or switches within a page, and what closes. */
function localActions(
  frames: Frames,
  track: CursorTrack,
  threshold: number
): { opened: Action[]; closed: Action[] } {
  const { data, w, h, sampleMs } = frames
  const size = w * h
  const count = Math.floor(data.length / size)
  const frame = (i: number) => frameAt(frames, i)
  const changedIn = (a: Uint8Array, b: Uint8Array, box: Box, earlier = a) =>
    countChanged(a, b, earlier, box, { w, h, threshold })
  const span = spanFor(sampleMs)
  const join = Math.round(R.joinMs / sampleMs)
  const least = size * R.minPixels
  const nearPage = (i: number) =>
    track.page.slice(Math.max(0, i - 1), i + span + 1).includes(true)

  // What happens at once is one action; what builds up slowly (typing) is
  // one too, until something happens at once in the same place.
  const slow: Action[] = []
  const sudden: Action[] = []
  for (let sample = 1; sample + 1 < count; sample++) {
    if (nearPage(sample)) continue
    const { places } = changedPlaces(
      frame(sample - 1),
      frame(sample + span - 1),
      frames,
      threshold
    )
    for (const { box, pixels } of places) {
      const strong = pixels >= least
      const list = strong ? sudden : slow
      const wait = strong ? 1 : join
      const between = (action: Action, first: number) =>
        first > action.last && first <= sample
      const current = list.findLast(
        (action) =>
          sample - action.last <= wait &&
          touches(action.box, box, 0.04) &&
          !track.page.slice(action.last, sample).includes(true) &&
          (strong ||
            !sudden.some(
              (other) =>
                between(action, other.first) &&
                touches(other.box, action.box, 0)
            ))
      )
      if (current) {
        current.last = sample
        current.box = union(current.box, box)
      } else {
        list.push({ first: sample, last: sample, box })
      }
    }
  }

  const back = Math.round(R.lookBackMs / sampleMs)
  const second = Math.max(1, Math.round(1000 / sampleMs))
  const opened: Action[] = []
  const closed: Action[] = []
  const counts = (action: Action, typed: boolean) => {
    if (sideOf(action.box) > R.maxSide) return false
    const before = frame(action.first - 1)
    const after = frame(action.last + span - 1)
    const changed = changedIn(before, after, action.box)
    if (changed < least) return false
    const less =
      detailIn(after, action.box, w, h) < detailIn(before, action.box, w, h)
    // Something closing shows again what was there before: not worth a
    // zoom. Before what opened there, or lately with less to see.
    const isBack = (sample: number) =>
      changedIn(frame(sample), after, action.box) < changed * 0.2
    const closes = opened.some(
      (other) =>
        other.last < action.first &&
        touches(other.box, action.box, 0) &&
        !track.page.slice(other.first, action.first).includes(true) &&
        isBack(other.first - 1)
    )
    const until = Math.max(0, action.first - back)
    let left = closes
    for (let i = action.first - 1; less && !left && i >= until; i -= second) {
      left = isBack(i)
    }
    if (left) {
      closed.push(action)
      return false
    }
    if (typed && (action.last - action.first) * sampleMs < R.typingMs) {
      return false
    }
    // Under a cursor things light up, and go back once it leaves: only
    // something new and big (a menu that opens on hover) is worth it.
    if (!typed && (less || changed < least * R.hoverFactor)) {
      const shows = action.first + span - 1
      if (track.moved[shows]) return false
      const leaves = track.moved.indexOf(true, shows + 1)
      if (
        leaves !== -1 &&
        !track.page.slice(shows, leaves + 2).includes(true) &&
        changedIn(before, frame(leaves + 1), action.box) < changed * 0.4
      ) {
        return false
      }
    }
    // Where the cursor was a moment ago, the page shows again: only what
    // is new counts.
    return [1, 3].every((seconds) => {
      const earlier = frame(action.first - 1 - seconds * second)
      return changedIn(before, after, action.box, earlier) >= least
    })
  }
  // Compared frames start up to a span before the change itself.
  const settled = (action: Action): Action => ({
    ...action,
    first: action.first + span - 1,
    last: Math.max(action.last, action.first + span - 1),
  })
  const all = [
    ...slow.map((action) => ({ action, typed: true })),
    ...sudden.map((action) => ({ action, typed: false })),
  ].sort((a, b) => a.action.first - b.action.first)
  for (const { action, typed } of all) {
    if (counts(action, typed)) opened.push(action)
  }
  return { opened: opened.map(settled), closed: closed.map(settled) }
}

function isDark(data: Uint8Array) {
  let sum = 0
  let count = 0
  for (let i = 0; i < data.length; i += 997) {
    sum += data[i]!
    count++
  }
  return sum / Math.max(1, count) < R.darkBelow
}

/**
 * Changed pixels inside a box between two frames, leaving out the ones
 * that went back to what they were in `earlier`.
 */
function countChanged(
  a: Uint8Array,
  b: Uint8Array,
  earlier: Uint8Array,
  box: Box,
  { w, h, threshold }: { w: number; h: number; threshold: number }
) {
  const differs = (x: number, y: number) => Math.abs(x - y) > threshold
  let changed = 0
  for (let y = Math.floor(box.y0 * h); y < Math.min(h, box.y1 * h); y++) {
    for (let x = Math.floor(box.x0 * w); x < Math.min(w, box.x1 * w); x++) {
      const i = y * w + x
      if (differs(a[i]!, b[i]!) && differs(earlier[i]!, b[i]!)) changed++
    }
  }
  return changed
}

/**
 * The dialog that opened between two frames, if the rest of the page only
 * got darker (every pixel by about the same share). Null otherwise.
 */
function dialogIn(
  before: Uint8Array,
  after: Uint8Array,
  grid: { w: number; h: number },
  threshold: number
) {
  const shares: number[] = []
  for (let i = 0; i < before.length; i += 7) {
    if (before[i]! > 60) shares.push(after[i]! / before[i]!)
  }
  if (shares.length < 60) return null
  shares.sort((a, b) => a - b)
  const share = shares[Math.floor(shares.length / 2)]!
  if (share < 0.2 || share > 0.88) return null
  const expected = before.map((value) => Math.round(value * share))
  const largest = changedPlaces(expected, after, grid, threshold)
    .places.map((place) => place.box)
    .sort((a, b) => areaOf(b) - areaOf(a))[0]
  if (!largest || areaOf(largest) < 0.02 || areaOf(largest) > 0.5) return null
  return largest
}

function toZooms(
  actions: Action[],
  closed: Action[],
  scrolls: number[],
  sampleMs: number,
  durationMs: number
): ZoomItem[] {
  const zooms: (ZoomItem & { box: Box })[] = []
  for (const action of actions) {
    const { box } = action
    const atMs = action.first * sampleMs
    if (atMs < R.settleMs || atMs > durationMs - R.tailMs) continue
    // A menu stays in view until it closes, if that's soon.
    const closing = closed.find(
      (other) =>
        other.first > action.last &&
        (other.first - action.last) * sampleMs <= R.waitMs &&
        touches(other.box, box, 0)
    )
    const scroll = scrolls.find((sample) => sample > action.last)
    const last = zooms.at(-1)
    const endMs = Math.min(
      durationMs,
      Math.max(
        (action.last + 1) * sampleMs,
        closing ? closing.first * sampleMs : 0
      ) + R.holdMs,
      // The camera goes back out to scroll.
      scroll === undefined ? Infinity : scroll * sampleMs
    )
    const startMs = Math.max(
      0,
      Math.min(atMs - R.leadMs, endMs - R.minMs),
      endMs - R.maxMs
    )
    const zoom = {
      id: `z${zooms.length + 1}`,
      startMs: Math.round(startMs),
      endMs: Math.round(endMs),
      ...aim(box),
      zoom: null,
      box,
    }
    const scrolled =
      last !== undefined &&
      scrolls.some(
        (sample) =>
          sample * sampleMs >= last.endMs - sampleMs && sample < action.first
      )
    if (last && !scrolled && zoom.startMs < last.endMs + R.panMs) {
      const both = union(last.box, box)
      // The same place, or too soon to look at one after the other.
      if (sideOf(both) <= 0.3) {
        Object.assign(last, aim(both), {
          box: both,
          endMs: Math.max(last.endMs, zoom.endMs),
        })
        continue
      }
      if (zoom.startMs - last.startMs < R.minMs) {
        last.endMs = Math.max(last.endMs, Math.min(zoom.endMs, atMs))
        continue
      }
      last.endMs = zoom.startMs
    } else if (last && zoom.startMs < last.endMs) {
      zoom.startMs = last.endMs
    }
    if (zoom.endMs - zoom.startMs < R.minMs * 0.75) continue
    zooms.push(zoom)
  }
  return zooms.slice(0, R.maxZooms).map(({ box: _box, ...zoom }) => zoom)
}

const round3 = (n: number) => Math.round(n * 1000) / 1000

/** The middle of a box, and how far the camera can go in and still show it. */
function aim(box: Box) {
  return {
    x: round3((box.x0 + box.x1) / 2),
    y: round3((box.y0 + box.y1) / 2),
    fit: round3(Math.min(2.4, Math.max(1, 0.75 / sideOf(box)))),
  }
}
