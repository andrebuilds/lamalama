import { useMemo } from "react"
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion"

import {
  defaultSubtitles,
  defaultWebcam,
  shortCues,
  subtitleCues,
  webcamBox,
  type ClipEdit,
  type SubtitleCue,
  type SubtitleLine,
  type SubtitleLook,
  type SubtitleSettings,
  type WebcamSettings,
} from "@/shared/motion"

import { spokenColors, type StageFonts } from "./TextLayer"

const looks: Record<
  SubtitleLook,
  { size: number; lineHeight: number; weight: number }
> = {
  // Sizes in % of the stage's short side.
  highlight: { size: 5, lineHeight: 1.25, weight: 700 },
  boxed: { size: 4.2, lineHeight: 1.45, weight: 600 },
  pop: { size: 8.6, lineHeight: 1.1, weight: 700 },
}

const fadeMs = 120

/** The cue on screen at `ms`, if any (they're in order). */
export function cueAt(cues: SubtitleCue[], ms: number) {
  return cues.find((cue) => ms >= cue.startMs && ms < cue.endMs)
}

/** The word being said: it stays lit until the next one starts. */
export function wordAt(cue: SubtitleCue, ms: number) {
  return cue.words.findLastIndex((word) => ms >= word.startMs)
}

/**
 * Where the lines sit. Beside the webcam's bubble when there's room, above
 * (or below) it when the stage is too narrow for both.
 */
export function subtitleBox(
  settings: Pick<SubtitleSettings, "position">,
  webcam: WebcamSettings | null,
  { width, height }: { width: number; height: number }
) {
  const short = Math.min(width, height)
  const edge = 0.07 * short
  let maxWidth = width * 0.86
  let offset = edge
  if (webcam?.shown && settings.position !== "middle") {
    // At its largest, so the words don't move with the camera.
    const bubble = webcamBox(webcam, { width, height, zoom: 1 })
    if (webcam.position.startsWith(settings.position)) {
      const inner = webcam.position.endsWith("left")
        ? width / 2 - (bubble.left + bubble.size)
        : bubble.left - width / 2
      const beside = 2 * (inner - 0.03 * short)
      if (beside >= width * 0.5) maxWidth = Math.min(maxWidth, beside)
      else offset = edge + bubble.size + 0.02 * short
    }
  }
  return { maxWidth, offset }
}

/** What's said, on the video: each word lights up as it's spoken. */
export function SubtitleLayer({
  lines,
  settings = defaultSubtitles,
  webcam,
  edit,
  durationMs,
  fonts,
  accents,
}: {
  lines: SubtitleLine[]
  settings?: SubtitleSettings
  /** The bubble to stay clear of; null = the clip has no webcam. */
  webcam: WebcamSettings | null
  edit: ClipEdit
  durationMs: number
  fonts: StageFonts
  accents: (string | null | undefined)[]
}) {
  const frame = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const { look, position } = settings
  const cues = useMemo(() => {
    const whole = subtitleCues(lines, edit, durationMs)
    return look === "pop" ? shortCues(whole) : whole
  }, [lines, edit, durationMs, look])

  const ms = (frame / fps) * 1000
  const cue = cueAt(cues, ms)
  if (!cue) return null

  const style = looks[look]
  const unit = Math.min(width, height) / 100
  const colors = spokenColors(accents, settings.color)
  const { maxWidth, offset } = subtitleBox(settings, webcam, { width, height })
  const spoken = wordAt(cue, ms)
  // Fades in only out of nothing: lines that follow each other just change.
  const follows = cues.some((other) => other.endMs === cue.startMs)
  const entered = follows ? 1 : Math.min(1, (ms - cue.startMs) / fadeMs + 0.2)

  return (
    <AbsoluteFill
      data-testid="subtitles"
      style={{
        alignItems: "center",
        justifyContent:
          position === "top"
            ? "flex-start"
            : position === "middle"
              ? "center"
              : "flex-end",
        padding: position === "middle" ? 0 : `${offset}px 0`,
        pointerEvents: "none",
      }}
    >
      <div
        // Right-to-left languages read the right way round.
        dir="auto"
        style={{
          maxWidth,
          opacity: entered,
          textAlign: "center",
          textWrap: "balance",
          fontFamily: look === "pop" ? fonts.heading : fonts.body,
          fontWeight: look === "pop" ? fonts.headingWeight : style.weight,
          fontSize: `${style.size * unit * settings.size}px`,
          lineHeight: style.lineHeight,
          color: "#ffffff",
          textRendering: "geometricPrecision",
          ...(look === "boxed"
            ? {
                background: "rgb(0 0 0 / 0.72)",
                wordSpacing: "0.12em",
                padding: "0.25em 0.6em",
                borderRadius: "0.45em",
              }
            : {
                // An outline and a soft shadow: readable on anything.
                WebkitTextStroke: "0.13em rgb(0 0 0 / 0.85)",
                wordSpacing: "0.06em",
                paintOrder: "stroke fill",
                textShadow: "0 0.06em 0.3em rgb(0 0 0 / 0.55)",
              }),
        }}
      >
        {cue.words.map((word, i) => (
          <span key={i}>
            {i > 0 && " "}
            <span style={wordStyle(look, i === spoken, colors)}>
              {word.text}
            </span>
          </span>
        ))}
      </div>
    </AbsoluteFill>
  )
}

function wordStyle(
  look: SubtitleLook,
  spoken: boolean,
  colors: ReturnType<typeof spokenColors>
): React.CSSProperties {
  if (look === "boxed") {
    return {
      borderRadius: "0.25em",
      padding: "0.05em 0.18em",
      // The padding never moves the words around.
      margin: "0 -0.18em",
      boxDecorationBreak: "clone",
      WebkitBoxDecorationBreak: "clone",
      ...(spoken && { background: colors.box, color: colors.onBox }),
    }
  }
  if (!spoken) return {}
  return look === "pop"
    ? {
        color: colors.text,
        display: "inline-block",
        transform: "scale(1.08)",
      }
    : { color: colors.text }
}

/** The webcam to stay clear of, for a clip that has one. */
export const webcamFor = (
  cameraUrl: string | null,
  webcam: WebcamSettings | undefined
) => (cameraUrl ? (webcam ?? defaultWebcam) : null)
