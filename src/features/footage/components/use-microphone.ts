"use client"

import { useEffect, useState } from "react"

import {
  micConstraints,
  micProblem,
  readMicChoice,
  saveMicChoice,
  type MicChoice,
} from "../lib/microphone"

type Live = {
  /** The request it answers, so an old answer never shows for a new one. */
  request: number
  /**
   * What to record: the voice through Web Audio, not the microphone's own
   * track. If the microphone is unplugged this one goes on, silent, and so
   * does the recording.
   */
  track: MediaStreamTrack
  analyser: AnalyserNode
  lost: boolean
}

export type Microphone = {
  choice: MicChoice
  choose: (choice: MicChoice) => void
  /** "asking" while the browser shows its permission prompt. */
  status: "off" | "asking" | "on" | "lost"
  live: Live | null
  /** Named only after the person allows the microphone. */
  devices: { id: string; label: string }[]
  problem: string | null
}

/**
 * The microphone for a recording: open while `enabled` and chosen, released
 * otherwise. Remembers the choice in this browser.
 */
export function useMicrophone(enabled: boolean): Microphone {
  const [{ choice, request }, setChosen] = useState(() => ({
    choice: readMicChoice(),
    request: 0,
  }))
  const [live, setLive] = useState<Live | null>(null)
  const [devices, setDevices] = useState<Microphone["devices"]>([])
  const [problem, setProblem] = useState<string | null>(null)
  const wanted = enabled && choice !== "off"

  useEffect(() => {
    if (!wanted) return
    let released = false
    let release = () => {}

    async function open() {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: micConstraints(choice),
      })
      const stop = () => stream.getTracks().forEach((track) => track.stop())
      // The dialog was closed while the browser was still asking.
      if (released) return stop()

      const context = new AudioContext()
      release = () => {
        stop()
        void context.close()
      }
      const source = context.createMediaStreamSource(stream)
      const analyser = context.createAnalyser()
      const output = context.createMediaStreamDestination()
      source.connect(analyser)
      source.connect(output)
      void context.resume()

      stream
        .getAudioTracks()[0]!
        .addEventListener("ended", () =>
          setLive((current) =>
            current?.request === request ? { ...current, lost: true } : current
          )
        )
      setLive({
        request,
        track: output.stream.getAudioTracks()[0]!,
        analyser,
        lost: false,
      })
      const all = await navigator.mediaDevices.enumerateDevices()
      if (released) return
      setDevices(
        all
          // Chrome lists its default twice, under made-up ids.
          .filter(
            ({ kind, deviceId }) =>
              kind === "audioinput" &&
              !["", "default", "communications"].includes(deviceId)
          )
          .map(({ deviceId, label }) => ({
            id: deviceId,
            label: label || "Microphone",
          }))
      )
    }

    open().catch((error: unknown) => {
      release()
      if (released) return
      // Off, so the recording can start without a voice.
      setProblem(micProblem(error))
      saveMicChoice("off")
      setChosen({ choice: "off", request: request + 1 })
    })
    return () => {
      released = true
      release()
      setLive(null)
    }
  }, [wanted, choice, request])

  const current = wanted && live?.request === request ? live : null
  return {
    choice,
    choose: (next) => {
      saveMicChoice(next)
      setProblem(null)
      setChosen({ choice: next, request: request + 1 })
    },
    status: !wanted
      ? "off"
      : !current
        ? "asking"
        : current.lost
          ? "lost"
          : "on",
    live: current,
    devices,
    problem,
  }
}
