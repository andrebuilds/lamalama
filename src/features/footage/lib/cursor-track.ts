/**
 * Follows the mouse cursor in a screen recording, and tells a scroll from
 * a new page. Pure: works on small grayscale frames.
 *
 * A website can't read the cursor of another tab or app, but it shows in
 * the picture: between two frames where nothing else happens, the only
 * places that differ are where it was and where it is.
 */
export type Frames = {
  /** Grayscale frames one after another, `w × h` bytes each. */
  data: Uint8Array
  w: number
  h: number
  sampleMs: number
}
export type Point = { x: number; y: number }
export type Box = { x0: number; y0: number; x1: number; y1: number }
export type Place = { box: Box; pixels: number }

const T = {
  blockSize: 8,
  /** Changed pixels that make a block count. */
  blockPixels: 2,
  /** A cursor covers less of the frame than this, on its longer side. */
  cursorSide: 0.055,
  /** Two marks this close are the same place. */
  near: 0.045,
  /** Changes in more of the frame than this: a new page, or a scroll. */
  pageArea: 0.12,
  /** Or this many places bigger than a cursor, this far apart. */
  pagePlaces: 3,
  pageReach: 0.6,
  /** Rows are compared by their average in this many columns. */
  columns: 24,
  /** The least of the picture that still shows after a scroll. */
  minOverlap: 0.2,
  /** How well a slid picture must match, against how much is in it. */
  scrollMatch: 0.55,
  /** And how much better than not sliding it at all. */
  scrollGain: 0.5,
  /** After this many new pages in a row it's a video playing: stop looking. */
  pageRun: 5,
} as const

export const centerOf = (box: Box): Point => ({
  x: (box.x0 + box.x1) / 2,
  y: (box.y0 + box.y1) / 2,
})
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

export function frameAt({ data, w, h }: Frames, index: number) {
  const size = w * h
  const last = Math.floor(data.length / size) - 1
  const at = Math.min(last, Math.max(0, index))
  return data.subarray(at * size, (at + 1) * size)
}

/**
 * The separate places that differ between two frames. `reach` is how many
 * blocks apart two changes can be and still be one place.
 */
export function changedPlaces(
  a: Uint8Array,
  b: Uint8Array,
  { w, h }: { w: number; h: number },
  threshold: number,
  reach = 2
): { places: Place[]; area: number } {
  const bs = T.blockSize
  const bw = Math.ceil(w / bs)
  const bh = Math.ceil(h / bs)
  const counts = new Uint16Array(bw * bh)
  for (let y = 0; y < h; y++) {
    const row = Math.floor(y / bs) * bw
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (Math.abs(a[i]! - b[i]!) > threshold) counts[row + (x >> 3)]!++
    }
  }
  const active = (i: number) => counts[i]! >= T.blockPixels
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
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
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

/** Each row's average brightness in a few columns: enough to match rows. */
function rowsOf(frame: Uint8Array, w: number, h: number) {
  const rows = new Float32Array(h * T.columns)
  for (let y = 0; y < h; y++) {
    for (let c = 0; c < T.columns; c++) {
      const from = Math.floor((c * w) / T.columns)
      const to = Math.floor(((c + 1) * w) / T.columns)
      let sum = 0
      for (let x = from; x < to; x++) sum += frame[y * w + x]!
      rows[y * T.columns + c] = sum / (to - from)
    }
  }
  return rows
}

/**
 * Whether one frame is the other slid up or down, by any distance that
 * leaves some of it in view. Compared with how much there is to see in the
 * part they share, so two blank areas don't count as a match.
 */
export function isScroll(a: Uint8Array, b: Uint8Array, w: number, h: number) {
  const from = rowsOf(a, w, h)
  const to = rowsOf(b, w, h)
  const C = T.columns
  const compare = (shift: number) => {
    const start = Math.max(0, -shift)
    const end = Math.min(h, h - shift)
    const mean = new Float32Array(C)
    for (let y = start; y < end; y++) {
      for (let c = 0; c < C; c++) mean[c]! += to[y * C + c]!
    }
    for (let c = 0; c < C; c++) mean[c]! /= end - start
    let error = 0
    let texture = 0
    for (let y = start; y < end; y++) {
      for (let c = 0; c < C; c++) {
        const value = to[y * C + c]!
        error += Math.abs(from[(y + shift) * C + c]! - value)
        texture += Math.abs(value - mean[c]!)
      }
    }
    return texture / (end - start) < C * 0.8 ? Infinity : error / texture
  }
  const still = compare(0)
  const furthest = Math.floor(h * (1 - T.minOverlap))
  for (let shift = 2; shift <= furthest; shift++) {
    for (const signed of [shift, -shift]) {
      const match = compare(signed)
      if (match < T.scrollMatch && match < still * T.scrollGain) return true
    }
  }
  return false
}

/** A cursor-sized change, and how much more there is to see in it now. */
type Mark = Point & { gain: number }

/** How much there is to see in a box: its edges, added up. */
export function detailIn(a: Uint8Array, box: Box, w: number, h: number) {
  let sum = 0
  for (let y = Math.floor(box.y0 * h); y < Math.min(h, box.y1 * h); y++) {
    for (let x = Math.floor(box.x0 * w) + 1; x < Math.min(w, box.x1 * w); x++) {
      sum += Math.abs(a[y * w + x]! - a[y * w + x - 1]!)
    }
  }
  return sum
}

/**
 * Where the cursor went, from the marks a move leaves: one where it was
 * and one where it is. Null when it didn't move.
 */
function whereTo(marks: Mark[], from: Point | null): Point | null {
  if (marks.length === 0) return null
  // Never seen before: it's where there is more to see than there was.
  if (!from) return marks.reduce((a, b) => (b.gain > a.gain ? b : a))
  const near = [...marks].sort((a, b) => distance(a, from) - distance(b, from))
  // The nearest one is where it left, even if we were a little off.
  const others =
    marks.length > 1
      ? near.slice(1)
      : near.filter((mark) => distance(mark, from) > T.near)
  return others[0] ?? null
}

export type CursorTrack = {
  /** Where the cursor is at each sample; null until it first moves. */
  at: (Point | null)[]
  /** Whether it moved between the sample before and this one. */
  moved: boolean[]
  /** Samples where most of the screen changed. */
  page: boolean[]
  /** Of those, the ones where it only scrolled. */
  scroll: boolean[]
}

/** Whether a place is no bigger than a cursor. */
export const isSmall = ({ box }: Place, w: number, h: number) =>
  Math.max(box.x1 - box.x0, ((box.y1 - box.y0) * h) / w) <= T.cursorSide

/** Changes all over the screen, though most of it is blank. */
function isSpread(places: Place[], w: number, h: number) {
  const boxes = places.filter((place) => !isSmall(place, w, h))
  if (boxes.length < T.pagePlaces) return false
  const span = (from: "x0" | "y0", to: "x1" | "y1") =>
    Math.max(...boxes.map((p) => p.box[to])) -
    Math.min(...boxes.map((p) => p.box[from]))
  return Math.max(span("x0", "x1"), span("y0", "y1")) > T.pageReach
}

export function trackCursor(frames: Frames, threshold: number): CursorTrack {
  const { data, w, h } = frames
  const count = Math.floor(data.length / (w * h))
  const track: CursorTrack = { at: [], moved: [], page: [], scroll: [] }
  let cursor: Point | null = null
  /** New pages one after the other, none of them a scroll. */
  let run = 0
  for (let i = 0; i < count; i++) {
    let moved = false
    let page = false
    let scroll = false
    if (i > 0) {
      const a = frameAt(frames, i - 1)
      const b = frameAt(frames, i)
      const { places, area } = changedPlaces(a, b, { w, h }, threshold, 1)
      if (area > T.pageArea || isSpread(places, w, h)) {
        page = true
        run++
        scroll = run <= T.pageRun && isScroll(a, b, w, h)
        if (scroll) run = 0
      } else {
        run = 0
        const marks = places
          .filter((place) => isSmall(place, w, h))
          .map(({ box }) => ({
            ...centerOf(box),
            gain: detailIn(b, box, w, h) - detailIn(a, box, w, h),
          }))
        const next = whereTo(marks, cursor)
        if (next) {
          cursor = { x: next.x, y: next.y }
          moved = true
        }
      }
    }
    track.at.push(cursor)
    track.moved.push(moved)
    track.page.push(page)
    track.scroll.push(scroll)
  }
  return track
}
