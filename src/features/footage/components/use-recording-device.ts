"use client"

import { useEffect, useRef, useState } from "react"

import {
  constraintsFor,
  deviceProblem,
  nameDevices,
  readChoice,
  saveChoice,
  type Device,
  type DeviceChoice,
  type NamedDevice,
} from "../lib/devices"

type Live<T> = {
  /** The request it answers, so an old answer never shows for a new one. */
  request: number
  value: T
  lost: boolean
}

export type RecordingDevice<T> = {
  choice: DeviceChoice
  choose: (choice: DeviceChoice) => void
  /** "asking" while the browser shows its permission prompt. */
  status: "off" | "asking" | "on" | "lost"
  live: T | null
  /** Named only after the person allows the device. */
  devices: NamedDevice[]
  /** The name of the one in use. */
  current: string
  problem: string | null
}

/** Turns the device's stream into what the recorder needs. */
type Prepare<T> = (stream: MediaStream) => { value: T; close?: () => void }

/**
 * A microphone or camera for a recording: open while `enabled` and chosen,
 * released otherwise. Remembers the choice in this browser. Until `locked`
 * (the take has started), "default" follows the computer: plug in a headset
 * and it's the one.
 */
function useRecordingDevice<T>(
  device: Device,
  { enabled, locked }: { enabled: boolean; locked: boolean },
  prepare: Prepare<T>
): RecordingDevice<T> {
  const [{ choice, request }, setChosen] = useState(() => ({
    choice: readChoice(device),
    request: 0,
  }))
  const [live, setLive] = useState<Live<T> | null>(null)
  const [names, setNames] = useState({
    devices: [] as NamedDevice[],
    current: "",
  })
  const [problem, setProblem] = useState<string | null>(null)
  /** The devices plugged in when this one was opened. */
  const known = useRef("")
  const wanted = enabled && choice !== "off"

  useEffect(() => {
    if (!wanted) return
    let released = false
    let release = () => {}

    async function open() {
      const stream = await navigator.mediaDevices.getUserMedia(
        constraintsFor(device, choice)
      )
      const stop = () => stream.getTracks().forEach((track) => track.stop())
      // The dialog was closed while the browser was still asking.
      if (released) return stop()

      const { value, close } = prepare(stream)
      release = () => {
        stop()
        close?.()
      }
      const track = stream.getTracks()[0]!
      track.addEventListener("ended", () =>
        setLive((current) =>
          current?.request === request ? { ...current, lost: true } : current
        )
      )
      const all = await navigator.mediaDevices.enumerateDevices()
      if (released) return
      const named = nameDevices(device, all, {
        id: track.getSettings().deviceId,
        label: track.label,
      })
      known.current = idsOf(named.devices)
      setNames(named)
      setLive({ request, value, lost: track.readyState === "ended" })
    }

    open().catch((error: unknown) => {
      release()
      if (released) return
      // Off, so the recording can start without it.
      setProblem(deviceProblem(device, error))
      saveChoice(device, "off")
      setChosen({ choice: "off", request: request + 1 })
    })
    return () => {
      released = true
      release()
      setLive(null)
    }
  }, [device, wanted, choice, request, prepare])

  // Something was plugged in or out while choosing.
  useEffect(() => {
    if (!wanted || locked) return
    let stale = false
    async function refresh() {
      const all = await navigator.mediaDevices.enumerateDevices()
      if (stale) return
      const { devices } = nameDevices(device, all, { label: "" })
      // Some browsers announce a change just for having been allowed.
      if (idsOf(devices) === known.current) return
      known.current = idsOf(devices)
      if (choice === "default") {
        setChosen((current) => ({ ...current, request: current.request + 1 }))
      } else {
        setNames((current) => ({ ...current, devices }))
      }
    }
    const { mediaDevices } = navigator
    mediaDevices.addEventListener("devicechange", refresh)
    return () => {
      stale = true
      mediaDevices.removeEventListener("devicechange", refresh)
    }
  }, [device, wanted, locked, choice])

  const current = wanted && live?.request === request ? live : null
  return {
    choice,
    choose: (next) => {
      saveChoice(device, next)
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
    live: current?.value ?? null,
    devices: names.devices,
    current: names.current,
    problem,
  }
}

const idsOf = (devices: NamedDevice[]) =>
  devices
    .map(({ id }) => id)
    .sort()
    .join()

export type Microphone = RecordingDevice<{
  /**
   * What to record: the voice through Web Audio, not the microphone's own
   * track. If the microphone is unplugged this one goes on, silent, and so
   * does the recording.
   */
  track: MediaStreamTrack
  analyser: AnalyserNode
}>

function prepareVoice(stream: MediaStream) {
  const context = new AudioContext()
  const source = context.createMediaStreamSource(stream)
  const analyser = context.createAnalyser()
  const output = context.createMediaStreamDestination()
  source.connect(analyser)
  source.connect(output)
  void context.resume()
  return {
    value: { track: output.stream.getAudioTracks()[0]!, analyser },
    close: () => void context.close(),
  }
}

export type Camera = RecordingDevice<MediaStream>

const prepareFace = (stream: MediaStream) => ({ value: stream })

export const useMicrophone = (when: {
  enabled: boolean
  locked: boolean
}): Microphone => useRecordingDevice("microphone", when, prepareVoice)

export const useCamera = (when: {
  enabled: boolean
  locked: boolean
}): Camera => useRecordingDevice("camera", when, prepareFace)
