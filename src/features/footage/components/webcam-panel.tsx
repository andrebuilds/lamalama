"use client"

import { EyeOffIcon, TrashIcon } from "lucide-react"

import {
  defaultWebcam,
  hideWebcam,
  webcamLimits,
  webcamPositions,
  type WebcamPosition,
  type WebcamSettings,
  type WebcamShape,
} from "@/shared/motion"
import { cn } from "@/shared/lib/utils"
import { Button } from "@/shared/ui/button"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
} from "@/shared/ui/field"
import { Switch } from "@/shared/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/shared/ui/toggle-group"

import { formatTimecode } from "../lib/format"
import { PanelHeading, SliderField } from "./editor-panels"

const positionLabels: Record<WebcamPosition, string> = {
  "top-left": "Top left",
  "top-right": "Top right",
  "bottom-left": "Bottom left",
  "bottom-right": "Bottom right",
}

const dotPlaces: Record<WebcamPosition, string> = {
  "top-left": "items-start justify-start",
  "top-right": "items-start justify-end",
  "bottom-left": "items-end justify-start",
  "bottom-right": "items-end justify-end",
}

/** How long a new hidden stretch is, until its end is set. */
const newStretchMs = 3000

/** The webcam bubble: where it sits, how it looks, when it's away. */
export function WebcamPanel({
  webcam = defaultWebcam,
  failed,
  playheadMs,
  durationMs,
  toAdMs,
  onChange,
  onSeek,
}: {
  webcam?: WebcamSettings
  /** The recording had a webcam file, but it couldn't be read. */
  failed: boolean
  /** In footage time. */
  playheadMs: number
  durationMs: number
  /** Footage time → the video's own time, which the player shows. */
  toAdMs: (sourceMs: number) => number
  onChange: (webcam: WebcamSettings, control: string) => void
  onSeek: (sourceMs: number) => void
}) {
  const set = (patch: Partial<WebcamSettings>, control: string) =>
    onChange({ ...webcam, ...patch }, control)
  const heading = (
    <PanelHeading
      title="Webcam"
      description="Your face over the video. It stays in its corner while the camera moves, and follows your cuts."
    />
  )

  if (failed) {
    return (
      <div className="flex flex-col gap-6">
        {heading}
        <p className="rounded-md bg-muted/60 px-3 py-2 text-sm">
          We couldn’t read your webcam’s recording, so this clip has your screen
          and voice only. Record it again to add your face.
        </p>
      </div>
    )
  }

  const canHide =
    webcam.hidden.length < webcamLimits.hidden && playheadMs < durationMs - 200

  return (
    <div className="flex flex-col gap-6">
      {heading}
      <Field orientation="horizontal">
        <Switch
          id="webcam-shown"
          checked={webcam.shown}
          onCheckedChange={(shown) => set({ shown }, "shown")}
        />
        <FieldLabel htmlFor="webcam-shown">Show the webcam</FieldLabel>
      </Field>

      {webcam.shown && (
        <>
          <Field>
            <span className="text-sm font-medium">Shape</span>
            <ToggleGroup
              aria-label="Webcam shape"
              variant="outline"
              className="grid grid-cols-2 gap-1"
              value={[webcam.shape]}
              onValueChange={(values) => {
                const shape = values[0] as WebcamShape | undefined
                if (shape) set({ shape }, "shape")
              }}
            >
              <ToggleGroupItem value="circle" className="w-full">
                Circle
              </ToggleGroupItem>
              <ToggleGroupItem value="rounded" className="w-full">
                Rounded
              </ToggleGroupItem>
            </ToggleGroup>
          </Field>

          <Field>
            <span className="text-sm font-medium">Position</span>
            <ToggleGroup
              aria-label="Webcam position"
              variant="outline"
              className="grid grid-cols-4 gap-1"
              value={[webcam.position]}
              onValueChange={(values) => {
                const position = values[0] as WebcamPosition | undefined
                if (position) set({ position }, "position")
              }}
            >
              {webcamPositions.map((position) => (
                <ToggleGroupItem
                  key={position}
                  value={position}
                  aria-label={positionLabels[position]}
                  className="w-full px-0"
                >
                  <span
                    aria-hidden
                    className={cn(
                      "flex h-4 w-6 rounded-xs border border-current p-0.5",
                      dotPlaces[position]
                    )}
                  >
                    <span className="size-1.5 rounded-full bg-current" />
                  </span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </Field>

          <SliderField
            label="Size"
            value={webcam.size}
            min={webcamLimits.size.min}
            max={webcamLimits.size.max}
            step={0.01}
            format={(value) => `${Math.round(value * 100)}%`}
            onChange={(size) => set({ size }, "size")}
          />

          <Field orientation="horizontal">
            <Switch
              id="webcam-mirrored"
              checked={webcam.mirrored}
              onCheckedChange={(mirrored) => set({ mirrored }, "mirrored")}
            />
            <FieldContent>
              <FieldLabel htmlFor="webcam-mirrored">Mirror</FieldLabel>
              <FieldDescription>
                Turn it off if something you hold up has text on it.
              </FieldDescription>
            </FieldContent>
          </Field>

          <Field orientation="horizontal">
            <Switch
              id="webcam-shrink"
              checked={webcam.shrinkOnZoom}
              onCheckedChange={(shrinkOnZoom) =>
                set({ shrinkOnZoom }, "shrink")
              }
            />
            <FieldContent>
              <FieldLabel htmlFor="webcam-shrink">
                Smaller when zoomed in
              </FieldLabel>
              <FieldDescription>
                Leaves room for what the camera is showing.
              </FieldDescription>
            </FieldContent>
          </Field>

          <section
            className="flex flex-col gap-3"
            aria-labelledby="webcam-hidden-heading"
          >
            <div className="flex flex-col gap-1">
              <h3 id="webcam-hidden-heading" className="text-sm font-medium">
                Hide for a while
              </h3>
              <p className="text-sm text-muted-foreground">
                Put the playhead where your face should go away.
              </p>
            </div>
            {webcam.hidden.length > 0 && (
              <ul className="flex flex-col gap-2">
                {webcam.hidden.map((range, index) => {
                  const others = webcam.hidden.filter((_, i) => i !== index)
                  const from = formatTimecode(toAdMs(range.startMs))
                  const to = formatTimecode(toAdMs(range.endMs))
                  return (
                    <li
                      key={range.startMs}
                      className="flex items-center gap-1 rounded-md border bg-background p-1"
                    >
                      <Button
                        variant="ghost"
                        size="sm"
                        className="min-w-0 flex-1 justify-start px-2 font-mono text-xs"
                        aria-label={`Go to ${from}, hidden until ${to}`}
                        onClick={() => onSeek(range.startMs)}
                      >
                        {from} – {to}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={playheadMs <= range.startMs + 100}
                        aria-label={`End the stretch at ${from} at the playhead`}
                        onClick={() =>
                          onChange(
                            hideWebcam(
                              { ...webcam, hidden: others },
                              range.startMs,
                              playheadMs
                            ),
                            `hidden-end:${range.startMs}`
                          )
                        }
                      >
                        End here
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Show the webcam again from ${from}`}
                        onClick={() =>
                          set({ hidden: others }, `shown:${range.startMs}`)
                        }
                      >
                        <TrashIcon />
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
            <Button
              variant="outline"
              className="w-fit"
              disabled={!canHide}
              onClick={() =>
                onChange(
                  hideWebcam(
                    webcam,
                    playheadMs,
                    Math.min(durationMs, playheadMs + newStretchMs)
                  ),
                  `hide:${Math.round(playheadMs)}`
                )
              }
            >
              <EyeOffIcon data-icon="inline-start" />
              Hide from the playhead
            </Button>
          </section>
        </>
      )}
    </div>
  )
}
