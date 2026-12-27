import { OffthreadVideo, Sequence } from "remotion"

import {
  toSource,
  webcamBox,
  webcamPresence,
  type ClipEdit,
  type WebcamSettings,
} from "@/shared/motion"

import { PlayerFootage, type PlayerPart } from "./PlayerFootage"

const silent = () => 0
const plain = () => ({})

/**
 * The webcam over the stage: it follows the footage's cuts and speed, so
 * lips match the voice, but not the camera moves. The preview plays it with
 * the footage's own player (ready ahead of each cut); renders draw exact
 * frames.
 */
export function WebcamBubble({
  url,
  cameraMs,
  webcam,
  edit,
  durationMs,
  parts,
  adMs,
  fps,
  zoom,
  width,
  height,
  preview,
  playing,
  onVideoError,
}: {
  url: string
  /** Length of the webcam's file. */
  cameraMs: number
  webcam: WebcamSettings
  edit: ClipEdit
  durationMs: number
  parts: PlayerPart[]
  adMs: number
  fps: number
  /** The shot's zoom now. */
  zoom: number
  /** The stage. */
  width: number
  height: number
  preview: boolean
  playing: boolean
  onVideoError?: () => void
}) {
  if (!webcam.shown) return null
  const presence = webcamPresence(webcam, toSource(edit, durationMs, adMs), {
    cameraMs,
    durationMs,
  })
  const { size, left, top } = webcamBox(webcam, { width, height, zoom })
  const video = {
    display: "block",
    width: "100%",
    height: "100%",
    objectFit: "cover",
  } as const
  return (
    <div
      data-testid="webcam-bubble"
      style={{
        position: "absolute",
        left,
        top,
        width: size,
        height: size,
        borderRadius: webcam.shape === "circle" ? "50%" : size * 0.18,
        overflow: "hidden",
        // Kept mounted while hidden: a new video would have to load again.
        opacity: presence,
        transform: `scale(${0.85 + 0.15 * presence})`,
        boxShadow: `0 ${size * 0.04}px ${size * 0.14}px rgb(0 0 0 / 0.35)`,
        background: "#15171c",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: webcam.mirrored ? "scaleX(-1)" : undefined,
        }}
      >
        {preview ? (
          <PlayerFootage
            videoUrl={url}
            parts={parts}
            adMs={adMs}
            playing={playing}
            styleFor={plain}
            volumeFor={silent}
            onVideoError={onVideoError}
          />
        ) : (
          parts.map((part) => {
            const from = Math.round((part.outStartMs / 1000) * fps)
            const to = Math.round((part.outEndMs / 1000) * fps)
            return (
              <Sequence
                key={part.startMs}
                from={from}
                durationInFrames={Math.max(1, to - from)}
              >
                <OffthreadVideo
                  src={url}
                  muted
                  trimBefore={Math.round((part.startMs / 1000) * fps)}
                  playbackRate={part.speed}
                  onError={onVideoError}
                  style={video}
                />
              </Sequence>
            )
          })
        )}
      </div>
    </div>
  )
}
