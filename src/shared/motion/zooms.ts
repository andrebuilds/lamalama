import { z } from "zod"

import type { Presentation } from "./schema"

/**
 * Zooms: stretches of the footage where the camera goes in on a place and
 * comes back out. The worker finds them (features/footage/lib/zoom-finder)
 * and people edit them. They add to the shots set on moments: a zoom keeps
 * the angle of the shot it happens in.
 */
export const zoomStrengths = ["soft", "medium", "strong"] as const
export type ZoomStrength = (typeof zoomStrengths)[number]

export const zoomLimits = {
  items: 60,
  minMs: 500,
  level: { min: 1.1, max: 3 },
} as const

export const zoomItemSchema = z
  .object({
    id: z.string().min(1).max(40),
    /** In footage time. */
    startMs: z.number().int().min(0),
    endMs: z.number().int().min(0),
    /** The place, 0–1 of the frame. */
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    /** The closest zoom that still shows all of it. */
    fit: z.number().min(1).max(3),
    /** Set by hand; null follows the strength. */
    zoom: z
      .number()
      .min(zoomLimits.level.min)
      .max(zoomLimits.level.max)
      .nullable(),
  })
  .refine((item) => item.endMs > item.startMs)
export type ZoomItem = z.output<typeof zoomItemSchema>

export const zoomsSchema = z.object({
  enabled: z.boolean(),
  strength: z.enum(zoomStrengths),
  items: z.array(zoomItemSchema).max(zoomLimits.items),
})
export type Zooms = z.output<typeof zoomsSchema>

export const noZooms: Zooms = { enabled: true, strength: "medium", items: [] }

/** What the worker found in a clip (`footage.autoZooms`). */
export const autoZoomsSchema = z.object({
  // 1 looked at what changed, not at clicks: those are looked for again.
  version: z.literal(2),
  /** Used until someone changes them: on for recordings, not for uploads. */
  on: z.boolean(),
  /** Asked for, and not looked for yet. */
  pending: z.boolean().default(false),
  items: z.array(zoomItemSchema).max(zoomLimits.items),
})
export type AutoZooms = z.output<typeof autoZoomsSchema>

export function parseAutoZooms(value: unknown): AutoZooms | null {
  return autoZoomsSchema.safeParse(value).data ?? null
}

/** The clip's own zooms, or the ones found in it if nobody changed them. */
export function withAutoZooms(
  presentation: Presentation,
  autoZooms: unknown
): Presentation {
  if (presentation.zooms) return presentation
  const found = parseAutoZooms(autoZooms)
  if (!found?.on || found.items.length === 0) return presentation
  return { ...presentation, zooms: { ...noZooms, items: found.items } }
}

const strongest: Record<ZoomStrength, number> = {
  soft: 1.35,
  medium: 1.7,
  strong: 2.2,
}

/** How close the camera goes for a zoom. */
export function zoomLevel(item: ZoomItem, strength: ZoomStrength) {
  if (item.zoom !== null) return item.zoom
  return Math.max(1.2, Math.min(strongest[strength], item.fit))
}

/**
 * The point to zoom about (the camera's focus) so that `at` lands in the
 * middle of the frame, or as near as it gets without leaving its edges.
 */
export function zoomFocus(at: number, zoom: number) {
  if (zoom <= 1) return at
  return Math.min(1, Math.max(0, (at * zoom - 0.5) / (zoom - 1)))
}

/**
 * Adds or changes a zoom, keeping them in time order without overlaps: it
 * stops where its neighbours begin. Null when there's no room for it.
 */
export function placeZoom(
  items: ZoomItem[],
  item: ZoomItem,
  durationMs: number
): ZoomItem[] | null {
  const others = items.filter((other) => other.id !== item.id)
  const middle = (item.startMs + item.endMs) / 2
  const before = others.filter((o) => (o.startMs + o.endMs) / 2 <= middle)
  const after = others.filter((o) => (o.startMs + o.endMs) / 2 > middle)
  const from = Math.max(0, ...before.map((o) => o.endMs))
  const to = Math.min(durationMs, ...after.map((o) => o.startMs))
  const startMs = Math.round(Math.max(from, item.startMs))
  const endMs = Math.round(Math.min(to, item.endMs))
  if (endMs - startMs < zoomLimits.minMs) return null
  return [...before, { ...item, startMs, endMs }, ...after].sort(
    (a, b) => a.startMs - b.startMs
  )
}
