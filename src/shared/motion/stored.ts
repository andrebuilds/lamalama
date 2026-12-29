import { defaultPresentation } from "./presets"
import {
  presentationSchema,
  shotSchema,
  type Presentation,
  type Shot,
} from "./schema"
import { withAutoZooms } from "./zooms"

/** A stored shot, or null if missing or no longer valid. */
export function parseStoredShot(value: unknown): Shot | null {
  return shotSchema.safeParse(value).data ?? null
}

/**
 * The clip's presentation: its own if set, otherwise defaults with the
 * brand kit's colours as the background. `autoZooms` are the zooms found
 * in it (`footage.autoZooms`), used until someone changes them.
 */
export function presentationFor(
  stored: unknown,
  brandColors: { primary?: string; secondary?: string },
  autoZooms?: unknown
): Presentation {
  const own = presentationSchema.safeParse(stored).data
  if (own) return withAutoZooms(own, autoZooms)
  const from = brandColors.primary ?? defaultPresentation.background.from
  const to = brandColors.secondary ?? defaultPresentation.background.to
  return withAutoZooms(
    { ...defaultPresentation, background: { kind: "gradient", from, to } },
    autoZooms
  )
}
