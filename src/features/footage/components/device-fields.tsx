"use client"

import { MicIcon, MicOffIcon, VideoIcon, VideoOffIcon } from "lucide-react"
import { useEffect, useRef } from "react"

import { cn } from "@/shared/lib/utils"
import { Field, FieldDescription, FieldLabel } from "@/shared/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select"

import { levelFrom, type Device } from "../lib/devices"
import type {
  Camera,
  Microphone,
  RecordingDevice,
} from "./use-recording-device"

const looks = {
  microphone: { label: "Microphone", On: MicIcon, Off: MicOffIcon },
  camera: { label: "Camera", On: VideoIcon, Off: VideoOffIcon },
}

/** Which device to record with; `children` shows it's working. */
function DeviceField<T>({
  device,
  state,
  hint,
  children,
}: {
  device: Device
  state: RecordingDevice<T>
  hint: string
  children: React.ReactNode
}) {
  const { label, On, Off } = looks[device]
  const names: Record<string, string> = {
    off: "Off",
    default: state.current ? `Default: ${state.current}` : `Default ${device}`,
    ...Object.fromEntries(state.devices.map(({ id, label }) => [id, label])),
  }
  // Lost: shown as off, so picking the same one again turns it back on.
  const value = state.status === "lost" ? "off" : state.choice
  const problem =
    state.status === "lost"
      ? `Your ${device} was disconnected. Pick one to turn it on again.`
      : state.problem

  return (
    <Field>
      <FieldLabel htmlFor={`recording-${device}`}>{label}</FieldLabel>
      <Select
        value={value}
        onValueChange={(next) => next && state.choose(next)}
        disabled={state.status === "asking"}
      >
        <SelectTrigger id={`recording-${device}`} className="w-full">
          <SelectValue>
            {(id: string) => (
              <>
                {id === "off" ? <Off /> : <On />}
                <span className="truncate">{names[id] ?? label}</span>
              </>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {Object.entries(names).map(([id, name]) => (
            <SelectItem key={id} value={id}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {problem ? (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      ) : state.status === "asking" ? (
        <FieldDescription role="status">
          Your browser is asking to use the {device}. Allow it to go on.
        </FieldDescription>
      ) : state.status === "on" ? (
        children
      ) : (
        <FieldDescription>{hint}</FieldDescription>
      )}
    </Field>
  )
}

/** Before recording: which microphone, and whether it hears you. */
export function MicrophoneField({ mic }: { mic: Microphone }) {
  return (
    <DeviceField
      device="microphone"
      state={mic}
      hint="Turn it on to explain what you’re showing. We only record your voice, not your computer’s sound."
    >
      {mic.live && (
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <span>Say something: the bar should move.</span>
          <MicLevel analyser={mic.live.analyser} />
        </div>
      )}
    </DeviceField>
  )
}

/** Before recording: which camera, and what it sees. */
export function CameraField({ camera }: { camera: Camera }) {
  return (
    <DeviceField
      device="camera"
      state={camera}
      hint="Turn it on to show your face in a corner. You can move it, resize it or hide it later."
    >
      {camera.live && (
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <CameraPreview stream={camera.live} className="size-20" />
          <span>You’ll be able to move and resize it in the editor.</span>
        </div>
      )}
    </DeviceField>
  )
}

/** What the camera sees, as in a mirror. */
export function CameraPreview({
  stream,
  className,
}: {
  stream: MediaStream
  className?: string
}) {
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const element = video.current
    if (!element) return
    element.srcObject = stream
    // Refused only if it's gone already; there's nothing to show then.
    element.play().catch(() => undefined)
    return () => {
      element.srcObject = null
    }
  }, [stream])
  return (
    <video
      ref={video}
      muted
      playsInline
      aria-label="Your camera"
      className={cn(
        "shrink-0 -scale-x-100 rounded-full bg-projector object-cover",
        className
      )}
    />
  )
}

/** How loud the microphone is right now. */
export function MicLevel({ analyser }: { analyser: AnalyserNode }) {
  const bar = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const element = bar.current
    // In the floating window, its own clock: this page may be hidden.
    const view = element?.ownerDocument.defaultView
    if (!element || !view) return
    const samples = new Float32Array(analyser.fftSize)
    let shown = 0
    let frame = 0
    const draw = () => {
      analyser.getFloatTimeDomainData(samples)
      // Up at once, down slowly, or it flickers between words.
      shown = Math.max(levelFrom(samples), shown * 0.92)
      element.style.transform = `scaleX(${shown.toFixed(3)})`
      frame = view.requestAnimationFrame(draw)
    }
    draw()
    return () => view.cancelAnimationFrame(frame)
  }, [analyser])

  return (
    <span
      aria-hidden
      data-testid="mic-level"
      className="h-1.5 min-w-8 flex-1 overflow-hidden rounded-full bg-muted"
    >
      <span
        ref={bar}
        style={{ transform: "scaleX(0)" }}
        className="block size-full origin-left rounded-full bg-primary"
      />
    </span>
  )
}
