"use client"

import type { usePreviewMotion } from "@/shared/hooks/use-preview-motion"
import { Toggle } from "@/shared/ui/toggle"

/** Only for people whose system asks for less motion. */
export function StillPreviewToggle({
  motion,
}: {
  motion: ReturnType<typeof usePreviewMotion>
}) {
  if (!motion.asksLess) return null
  return (
    <Toggle
      variant="outline"
      size="sm"
      pressed={motion.still}
      onPressedChange={motion.setStill}
      title="Your system asks for less motion. This is only for the preview: the exported video keeps its movements."
    >
      Preview without movement
    </Toggle>
  )
}
