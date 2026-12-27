"use client"

import { MicIcon, MicOffIcon } from "lucide-react"
import { useEffect, useRef } from "react"

import { Field, FieldDescription, FieldLabel } from "@/shared/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select"

import { levelFrom } from "../lib/microphone"
import type { Microphone } from "./use-microphone"

/** Before recording: which microphone, and whether it hears you. */
export function MicrophoneField({ mic }: { mic: Microphone }) {
  const names: Record<string, string> = {
    off: "Off",
    default: "Default microphone",
    ...Object.fromEntries(mic.devices.map(({ id, label }) => [id, label])),
  }
  // Lost: shown as off, so picking the same one again turns it back on.
  const value = mic.status === "lost" ? "off" : mic.choice
  const problem =
    mic.status === "lost"
      ? "Your microphone was disconnected. Pick one to turn it on again."
      : mic.problem

  return (
    <Field>
      <FieldLabel htmlFor="recording-microphone">Microphone</FieldLabel>
      <Select
        value={value}
        onValueChange={(next) => next && mic.choose(next)}
        disabled={mic.status === "asking"}
      >
        <SelectTrigger id="recording-microphone" className="w-full">
          <SelectValue>
            {(id: string) => (
              <>
                {id === "off" ? <MicOffIcon /> : <MicIcon />}
                <span className="truncate">{names[id] ?? "Microphone"}</span>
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
      ) : mic.status === "asking" ? (
        <FieldDescription role="status">
          Your browser is asking to use the microphone. Allow it to go on.
        </FieldDescription>
      ) : mic.status === "on" && mic.live ? (
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <span>Say something: the bar should move.</span>
          <MicLevel analyser={mic.live.analyser} />
        </div>
      ) : (
        <FieldDescription>
          Turn it on to explain what you’re showing. We only record your voice,
          not your computer’s sound.
        </FieldDescription>
      )}
    </Field>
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
      className="h-1.5 min-w-12 flex-1 overflow-hidden rounded-full bg-muted"
    >
      <span
        ref={bar}
        style={{ transform: "scaleX(0)" }}
        className="block size-full origin-left rounded-full bg-primary"
      />
    </span>
  )
}
