"use client"

import { useRef } from "react"

/**
 * The take, before uploading it. The camera is a file of its own, so it
 * plays in a corner alongside the screen's video and its controls.
 */
export function ReviewPlayer({
  screenUrl,
  cameraUrl,
}: {
  screenUrl: string
  cameraUrl: string | null
}) {
  const screen = useRef<HTMLVideoElement>(null)
  const camera = useRef<HTMLVideoElement>(null)

  function follow() {
    const [main, face] = [screen.current, camera.current]
    if (!main || !face) return
    if (Math.abs(face.currentTime - main.currentTime) > 0.15) {
      face.currentTime = main.currentTime
    }
    face.playbackRate = main.playbackRate
    if (main.paused || main.ended) face.pause()
    else face.play().catch(() => undefined)
  }

  return (
    <div className="relative overflow-hidden rounded-md bg-projector">
      <video
        ref={screen}
        src={screenUrl}
        controls
        playsInline
        aria-label="Your recording"
        className="max-h-64 w-full"
        onPlay={follow}
        onPause={follow}
        onSeeked={follow}
        onTimeUpdate={follow}
        onRateChange={follow}
      />
      {cameraUrl && (
        <video
          ref={camera}
          src={cameraUrl}
          muted
          playsInline
          preload="auto"
          aria-label="Your camera"
          // Top right: the player's controls are at the bottom.
          className="pointer-events-none absolute top-3 right-3 size-16 -scale-x-100 rounded-full object-cover shadow-md"
        />
      )}
    </div>
  )
}
