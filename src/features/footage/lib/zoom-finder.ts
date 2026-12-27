import type { ZoomItem } from "@/shared/motion"

/**
 * Finds where the camera should zoom in a screen recording: the places
 * where something small changes and stays (a menu opens, a field fills
 * in, a switch flips). Pure: works on small grayscale frames.
 *
 * A website can't see clicks in another tab or app, so this looks at
 * their effect instead. Frames are compared 600ms apart, so the cursor
 * passing by, which leaves nothing behind, doesn't count.
 */
export const zoomRules = {
  /** Long side of the frames, in pixels (the analysis uses 160). */
  gridLong: 320,
  /** Brightness change (0–255) that counts; dark apps have less contrast. */
  pixelThreshold: 18,
  darkThreshold: 9,
  /** Below this average brightness an app is dark. */
  darkBelow: 80,
  blockSize: 8,
  /** Changed pixels that make a block count. */
  blockPixels: 2,
  /** How far apart in time two compared frames are. */
  spanMs: 600,
  /**
   * Share of the frame's pixels an action leaves changed once it's over.
   * A cursor that passed leaves none; one that rests there, fewer.
   */
  minPixels: 0.0006,
  /** Or changes this many places, all over the screen (text on white). */
  pagePlaces: 3,
  pageReach: 0.6,
  /** How far back a closing menu or message is compared. */
  lookBackMs: 12_000,
  /** How long a zoom waits for the thing it shows to close. */
  waitMs: 5000,
  /** A change spread over more of the frame than this is a new page. */
  pageArea: 0.3,
  /** The largest box worth zooming into, on its longer side. */
  maxSide: 0.5,
  /** Changes this close in time, in the same place, are one action. */
  joinMs: 1600,
  /** The camera leaves this long before the action, to be there for it. */
  leadMs: 600,
  /** And stays this long after its last change. */
  holdMs: 1500,
  minMs: 1800,
  maxMs: 15_000,
  /** With less time than this between two zooms, the camera pans across. */
  panMs: 1500,
  /** Nothing starts this close to the end. */
  tailMs: 700,
  maxZooms: 60,
} as const

const R = zoomRules

type Box = { x0: number; y0: number; x1: number; y1: number }
/** Samples (inclusive) and place of something that happened. */
type Action = { first: number; last: number; box: Box }

export type Frames = {
  /** Grayscale frames one after another, `w × h` bytes each. */
  data: Uint8Array
  w: number
  h: number
  sampleMs: number
}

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

/** Frame size to look at: long side `gridLong`, even sides, same shape. */
export function zoomGrid(width: number, height: number) {
  const scale = R.gridLong / Math.max(width, height)
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2)
  return { w: even(width), h: even(height) }
}

/** The separate places that differ between two frames. */
export function changedPlaces(
  a: Uint8Array,
  b: Uint8Array,
  w: number,
  h: number,
  threshold: number = R.pixelThreshold
): { places: Place[]; area: number } {
  const bs = R.blockSize
  const bw = Math.ceil(w / bs)
  const bh = Math.ceil(h / bs)
  const counts = new Uint16Array(bw * bh)
  for (let y = 0; y < h; y++) {
    const row = Math.floor(y / bs) * bw
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (Math.abs(a[i]! - b[i]!) > threshold) {
        counts[row + Math.floor(x / bs)]!++
      }
    }
  }
  const active = (i: number) => counts[i]! >= R.blockPixels
  const seen = new Uint8Array(bw * bh)
  const places: Place[] = []
  let blocks = 0
  for (let start = 0; start < counts.length; start++) {
    if (seen[start] || !active(start)) continue
    seen[start] = 1
    const queue = [start]
    let pixels = 0
    const box = { x0: bw, y0: bh, x1: 0, y1: 0 }
    while (queue.length > 0) {
      const at = queue.pop()!
      const x = at % bw
      const y = (at - x) / bw
      blocks++
      pixels += counts[at]!
      box.x0 = Math.min(box.x0, x)
      box.y0 = Math.min(box.y0, y)
      box.x1 = Math.max(box.x1, x + 1)
      box.y1 = Math.max(box.y1, y + 1)
      // One empty block between two changes still joins them (the gaps
      // between words and menu rows).
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= bw || ny >= bh) continue
          const next = ny * bw + nx
          if (seen[next] || !active(next)) continue
          seen[next] = 1
          queue.push(next)
        }
      }
    }
    places.push({
      box: {
        x0: (box.x0 * bs) / w,
        y0: (box.y0 * bs) / h,
        x1: Math.min(1, (box.x1 * bs) / w),
        y1: Math.min(1, (box.y1 * bs) / h),
      },
      pixels,
    })
  }
  return { places, area: blocks / (bw * bh) }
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

type Page = { first: number; last: number }
type Place = { box: Box; pixels: number }

/** Samples between two compared frames. */
const spanFor = (sampleMs: number) =>
  Math.max(1, Math.round(R.spanMs / sampleMs))

/** Every zoom worth making, in time order; none overlap. */
export function findZooms(frames: Frames, durationMs: number): ZoomItem[] {
  const { data, w, h, sampleMs } = frames
  const size = w * h
  const count = Math.floor(data.length / size)
  const frame = (i: number) => {
    const at = Math.min(count - 1, Math.max(0, i))
    return data.subarray(at * size, (at + 1) * size)
  }
  const threshold = isDark(data) ? R.darkThreshold : R.pixelThreshold
  const changedIn = (a: Uint8Array, b: Uint8Array, box: Box, earlier = a) =>
    countChanged(a, b, earlier, box, { w, h, threshold })
  const span = spanFor(sampleMs)
  const join = Math.round(R.joinMs / sampleMs)
  const least = size * R.minPixels

  // What changed at each sample, and when the whole page did.
  const changes: { sample: number; box: Box; strong: boolean }[] = []
  const pages: Page[] = []
  for (let i = 1; i + 1 < count; i++) {
    const { places, area } = changedPlaces(
      frame(i - 1),
      frame(i + span - 1),
      w,
      h,
      threshold
    )
    if (area > R.pageArea || spread(places, least)) {
      const last = pages.at(-1)
      if (last && i - last.last <= 1) last.last = i
      else pages.push({ first: i, last: i })
      continue
    }
    for (const { box, pixels } of places) {
      changes.push({ sample: i, box, strong: pixels >= least })
    }
  }

  // A dialog darkens the page behind it: that's an action, not a new page.
  const actions: Action[] = []
  const turns = pages.filter((page) => {
    const box = dialogIn(
      frame(page.first - 1),
      frame(page.last + span - 1),
      w,
      h,
      threshold
    )
    if (box) actions.push({ first: page.first, last: page.last, box })
    return !box
  })
  const nearPage = (i: number) =>
    pages.some((p) => i >= p.first - span && i <= p.last + span)

  // What happens at once is one action; what builds up slowly (typing) is
  // one too, until something happens at once in the same place.
  const slow: Action[] = []
  const sudden: Action[] = []
  for (const { sample, box, strong } of changes) {
    if (nearPage(sample)) continue
    const list = strong ? sudden : slow
    const wait = strong ? 1 : join
    const between = (action: Action, other: Page) =>
      other.first > action.last && other.first <= sample
    const current = list.findLast(
      (action) =>
        sample - action.last <= wait &&
        touches(action.box, box, 0.04) &&
        !turns.some((page) => between(action, page)) &&
        (strong ||
          !sudden.some(
            (other) =>
              between(action, other) && touches(other.box, action.box, 0)
          ))
    )
    if (current) {
      current.last = sample
      current.box = union(current.box, box)
    } else {
      list.push({ first: sample, last: sample, box })
    }
  }
  actions.push(...slow, ...sudden)
  actions.sort((a, b) => a.first - b.first)

  const back = Math.round(R.lookBackMs / sampleMs)
  const second = Math.max(1, Math.round(1000 / sampleMs))
  const closings: Action[] = []
  const kept = actions.filter((action) => {
    const before = frame(action.first - 1)
    const after = frame(action.last + span - 1)
    const changed = changedIn(before, after, action.box)
    if (changed < least) return false
    // Something closing shows again what was there before, and there's
    // less to see: not worth a zoom.
    if (detail(after, action.box, w, h) < detail(before, action.box, w, h)) {
      const until = Math.max(0, action.first - back)
      for (let i = action.first - 1; i >= until; i -= second) {
        if (changedIn(frame(i), after, action.box) < changed * 0.2) {
          closings.push(action)
          return false
        }
      }
    }
    // Where the cursor was a moment ago, the page shows again: only what
    // is new counts.
    return [1, 3].every((seconds) => {
      const earlier = frame(action.first - 1 - seconds * second)
      return changedIn(before, after, action.box, earlier) >= least
    })
  })
  return toZooms(kept, closings, turns, sampleMs, durationMs)
}

/** Changes all over the screen: a new page, or one that scrolls. */
function spread(places: Place[], least: number) {
  // Leaves out the cursor.
  const boxes = places.flatMap((p) => (p.pixels >= least / 2 ? [p.box] : []))
  if (boxes.length < R.pagePlaces) return false
  const all = boxes.reduce(union)
  return Math.max(all.x1 - all.x0, all.y1 - all.y0) > R.pageReach
}

/** How much there is to see in a box: its edges, added up. */
function detail(a: Uint8Array, box: Box, w: number, h: number) {
  let sum = 0
  for (let y = Math.floor(box.y0 * h); y < Math.min(h, box.y1 * h); y++) {
    for (let x = Math.floor(box.x0 * w) + 1; x < Math.min(w, box.x1 * w); x++) {
      sum += Math.abs(a[y * w + x]! - a[y * w + x - 1]!)
    }
  }
  return sum
}

/**
 * The dialog that opened between two frames, if the rest of the page only
 * got darker (every pixel by about the same share). Null otherwise.
 */
function dialogIn(
  before: Uint8Array,
  after: Uint8Array,
  w: number,
  h: number,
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
  const { places } = changedPlaces(expected, after, w, h, threshold)
  const areaOf = (box: Box) => (box.x1 - box.x0) * (box.y1 - box.y0)
  const largest = places
    .map((place) => place.box)
    .sort((a, b) => areaOf(b) - areaOf(a))[0]
  if (!largest || areaOf(largest) < 0.02 || areaOf(largest) > 0.5) return null
  return largest
}

function toZooms(
  actions: Action[],
  closings: Action[],
  pages: Page[],
  sampleMs: number,
  durationMs: number
): ZoomItem[] {
  const span = spanFor(sampleMs)
  const zooms: (ZoomItem & { box: Box })[] = []
  for (const action of actions) {
    const { box } = action
    const side = Math.max(box.x1 - box.x0, box.y1 - box.y0)
    if (side > R.maxSide) continue
    // Compared frames start up to a span before the change itself.
    const atMs = (action.first + span - 1) * sampleMs
    const lastMs = (action.last + 1) * sampleMs
    if (atMs > durationMs - R.tailMs) continue
    const startMs = Math.max(0, atMs - R.leadMs)
    const page = pages.find((p) => p.first > action.last)
    // A menu stays in view until it closes, if that's soon.
    const closing = closings.find(
      (other) =>
        other.first > action.last &&
        (other.first - action.last) * sampleMs <= R.waitMs &&
        touches(other.box, box, 0)
    )
    const endMs = Math.min(
      durationMs,
      startMs + R.maxMs,
      Math.max(
        lastMs + R.holdMs,
        startMs + R.minMs,
        closing ? (closing.first + span) * sampleMs : 0
      ),
      page ? (page.first + span - 1) * sampleMs : Infinity
    )
    if (endMs - startMs < 900) continue
    const zoom = {
      id: `z${zooms.length + 1}`,
      startMs: Math.round(startMs),
      endMs: Math.round(endMs),
      ...aim(box),
      zoom: null,
      box,
    }
    const last = zooms.at(-1)
    if (last && zoom.startMs < last.endMs + R.panMs) {
      const both = union(last.box, box)
      const bothSide = Math.max(both.x1 - both.x0, both.y1 - both.y0)
      // Too soon to look at both, one after the other: show both at once.
      if (zoom.startMs - last.startMs < R.minMs || bothSide <= 0.35) {
        if (bothSide > R.maxSide) {
          last.endMs = Math.max(last.endMs, zoom.endMs)
          continue
        }
        Object.assign(last, aim(both), {
          box: both,
          endMs: Math.max(last.endMs, zoom.endMs),
        })
        continue
      }
      // With a new page in between, the camera goes back out for it.
      const page = pages.some(
        (p) => p.first * sampleMs > last.startMs && p.first < action.first
      )
      if (!page || last.endMs > zoom.startMs) last.endMs = zoom.startMs
    }
    zooms.push(zoom)
  }
  return zooms.slice(0, R.maxZooms).map(({ box: _box, ...zoom }) => zoom)
}

const round3 = (n: number) => Math.round(n * 1000) / 1000

/** The middle of a box, and how far the camera can go in and still show it. */
function aim(box: Box) {
  const side = Math.max(box.x1 - box.x0, box.y1 - box.y0)
  return {
    x: round3((box.x0 + box.x1) / 2),
    y: round3((box.y0 + box.y1) / 2),
    fit: round3(Math.min(3, Math.max(1, 0.75 / side))),
  }
}
