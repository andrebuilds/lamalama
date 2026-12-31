"use client"

import { useState, useSyncExternalStore } from "react"

const query = "(prefers-reduced-motion: reduce)"
const subscribe = (onChange: () => void) => {
  const media = window.matchMedia(query)
  media.addEventListener("change", onChange)
  return () => media.removeEventListener("change", onChange)
}

/**
 * Whether the video preview leaves the camera's moves out. It plays them
 * even when the system asks for less motion: they're what's being edited,
 * they're in the export, and they only run after pressing Play. Many people
 * have Windows' animations off without thinking of video, and cuts where
 * they set a zoom look broken. Who does want less gets a switch.
 */
export function usePreviewMotion() {
  const asksLess = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  )
  const [wantsStill, setStill] = useState(false)
  return { asksLess, still: asksLess && wantsStill, setStill }
}
