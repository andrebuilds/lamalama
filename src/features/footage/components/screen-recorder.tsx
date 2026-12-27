"use client"

import {
  CircleIcon,
  FlagIcon,
  MicIcon,
  MicOffIcon,
  MonitorIcon,
  PauseIcon,
  PlayIcon,
  SquareIcon,
  VideoOffIcon,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"

import { cn } from "@/shared/lib/utils"
import { Button } from "@/shared/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog"
import { Field, FieldLabel } from "@/shared/ui/field"
import { Input } from "@/shared/ui/input"
import { Progress, ProgressLabel, ProgressValue } from "@/shared/ui/progress"
import { toast } from "@/shared/ui/toast"

import { formatDuration, videoTypeOf } from "../lib/format"
import { formatMinutes } from "../lib/limits"
import {
  canRecordScreen,
  copyStylesInto,
  documentPictureInPicture,
  newCaptureController,
  sharedSurface,
  trackCursor,
  pickRecordingType,
  recordingName,
} from "../lib/recorder"
import type { RecordingInfo } from "../lib/recording"
import { recordingClock } from "../lib/recording-clock"
import { sendFootage } from "../lib/send-footage"
import { footageLimits } from "../schema"
import {
  CameraField,
  CameraPreview,
  MicLevel,
  MicrophoneField,
} from "./device-fields"
import { ReviewPlayer } from "./review-player"
import {
  useCamera,
  useMicrophone,
  type Camera,
  type Microphone,
} from "./use-recording-device"

type Stage =
  | { name: "intro" }
  | { name: "countdown"; seconds: number }
  | { name: "recording" }
  | {
      name: "review"
      blob: Blob
      url: string
      camera: { blob: Blob; url: string } | null
      durationMs: number
    }
  | { name: "uploading"; progress: number }

const noSubscribe = () => () => {}

/** Plenty for a face a few hundred pixels wide. */
const cameraBitsPerSecond = 2_500_000

/**
 * Guided screen recording: tips → pick a screen → 3-2-1 → record with
 * "Mark moment" (floating over other apps in Chrome/Edge) → preview → upload
 * through the same path as file uploads. The voice, if the microphone is on,
 * is recorded into the video; what the computer plays is not. The camera, if
 * it's on, is a second file: the editor draws it over the video, where it can
 * still be moved or hidden.
 */
export function ScreenRecorder({
  kitId,
  onUploaded,
  maxBytes,
  maxDurationSeconds,
}: {
  kitId: string
  /** The recording is in storage and processing (e.g. to add it to a video). */
  onUploaded?: (footageId: string) => Promise<void> | void
  maxBytes: number
  maxDurationSeconds: number
}) {
  const router = useRouter()
  // Known only in the browser; false during server rendering.
  const supported = useSyncExternalStore(
    noSubscribe,
    canRecordScreen,
    () => false
  )
  const [open, setOpen] = useState(false)
  const [stage, setStage] = useState<Stage>({ name: "intro" })
  const [elapsedMs, setElapsedMs] = useState(0)
  const [marks, setMarks] = useState<number[]>([])
  const [name, setName] = useState("")
  const [paused, setPaused] = useState(false)
  const [surface, setSurface] = useState<RecordingInfo["surface"]>("unknown")
  const [pipWindow, setPipWindow] = useState<Window | null>(null)

  // Open only while it's needed: from the dialog to the end of the take.
  const when = {
    enabled:
      open &&
      (stage.name === "intro" ||
        stage.name === "countdown" ||
        stage.name === "recording"),
    locked: stage.name !== "intro",
  }
  const mic = useMicrophone(when)
  const camera = useCamera(when)

  const stream = useRef<MediaStream | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const cameraRecorder = useRef<MediaRecorder | null>(null)
  const [clock] = useState(() => recordingClock())
  const bytes = useRef(0)
  const pipRef = useRef<Window | null>(null)
  // Surface and cursor track, sent with the upload (see lib/recording).
  const cursor = useRef<ReturnType<typeof trackCursor> | null>(null)
  const recording = useRef<RecordingInfo | null>(null)

  // Tick the timer; stop at the length cap.
  useEffect(() => {
    if (stage.name !== "recording") return
    const timer = setInterval(() => {
      const ms = clock.elapsed()
      setElapsedMs(ms)
      if (ms >= maxDurationSeconds * 1000) stopRecording()
    }, 200)
    return () => clearInterval(timer)
  }, [stage.name, maxDurationSeconds, clock])

  // Release the screen and the mini window if the page goes away mid-take.
  useEffect(
    () => () => {
      stream.current?.getTracks().forEach((track) => track.stop())
      pipRef.current?.close()
    },
    []
  )

  function cleanUp() {
    cursor.current?.stop()
    stream.current?.getTracks().forEach((track) => track.stop())
    stream.current = null
    pipRef.current?.close()
    pipRef.current = null
    setPipWindow(null)
  }

  async function chooseScreen() {
    const voice = mic.live?.track
    const face = camera.live
    let media: MediaStream
    const controller = newCaptureController()
    try {
      media = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 },
        audio: false,
        ...(controller && { controller }),
      } as DisplayMediaStreamOptions)
    } catch {
      // The user closed the picker, or the browser refused.
      return
    }
    stream.current = media
    const track = media.getVideoTracks()[0]
    // "Stop sharing" in the browser's own bar ends the recording too.
    track?.addEventListener("ended", stopRecording)
    // Timed from the start of the recording, not of the countdown, and not
    // while it's paused (a negative time is ignored).
    clock.reset()
    cursor.current = trackCursor(controller, track, () =>
      clock.running() ? clock.elapsed() : -1
    )
    const shared = sharedSurface(track)
    setSurface(shared)
    recording.current = { version: 1, surface: shared, cursor: [] }
    await openMiniWindow()
    for (const seconds of [3, 2, 1]) {
      setStage({ name: "countdown", seconds })
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }
    startRecording(media, voice, face)
  }

  async function openMiniWindow() {
    const pip = documentPictureInPicture()
    if (!pip) return
    try {
      const win = await pip.requestWindow({ width: 340, height: 140 })
      copyStylesInto(win.document)
      win.addEventListener("pagehide", () => {
        pipRef.current = null
        setPipWindow(null)
      })
      pipRef.current = win
      setPipWindow(win)
    } catch {
      // Not allowed right now: the dialog's own buttons still work.
    }
  }

  /** A recorder for `media`, and its file once it stops. */
  function recorderFor(media: MediaStream, options: MediaRecorderOptions) {
    const chunks: Blob[] = []
    const rec = new MediaRecorder(media, options)
    rec.ondataavailable = (event) => {
      if (event.data.size === 0) return
      chunks.push(event.data)
      bytes.current += event.data.size
      // Leave headroom under the size cap.
      if (bytes.current > maxBytes * 0.95) stopRecording()
    }
    const file = new Promise<Blob>((resolve) => {
      rec.onstop = () =>
        resolve(
          new Blob(chunks, {
            type: rec.mimeType || options.mimeType || "video/webm",
          })
        )
    })
    return { rec, file }
  }

  function startRecording(
    media: MediaStream,
    voice: MediaStreamTrack | undefined,
    face: MediaStream | null
  ) {
    const typed = (sound: boolean) => {
      const mimeType = pickRecordingType({ sound })
      return mimeType ? { mimeType } : {}
    }
    bytes.current = 0
    const screenTake = recorderFor(
      voice ? new MediaStream([...media.getVideoTracks(), voice]) : media,
      typed(Boolean(voice))
    )
    // Unplugged during the countdown: nothing to record.
    const cameraTake = face?.active
      ? recorderFor(face, {
          ...typed(false),
          videoBitsPerSecond: cameraBitsPerSecond,
        })
      : null
    recorder.current = screenTake.rec
    cameraRecorder.current = cameraTake?.rec ?? null
    setMarks([])
    setElapsedMs(0)
    setPaused(false)
    clock.start()
    screenTake.rec.start(1000)
    cameraTake?.rec.start(1000)
    setStage({ name: "recording" })
    void finishTake(screenTake.file, cameraTake?.file)
  }

  /** Once the screen's recording stops: the camera's too, then the review. */
  async function finishTake(screenFile: Promise<Blob>, face?: Promise<Blob>) {
    const blob = await screenFile
    const durationMs = clock.elapsed()
    if (cameraRecorder.current && cameraRecorder.current.state !== "inactive") {
      cameraRecorder.current.stop()
    }
    const cameraBlob = await face
    if (recording.current && cursor.current) {
      recording.current.cursor = [...cursor.current.samples()]
    }
    cleanUp()
    setStage({
      name: "review",
      blob,
      url: URL.createObjectURL(blob),
      camera: cameraBlob?.size
        ? { blob: cameraBlob, url: URL.createObjectURL(cameraBlob) }
        : null,
      durationMs,
    })
    setName(recordingName())
    window.focus()
  }

  function stopRecording() {
    if (recorder.current && recorder.current.state !== "inactive") {
      recorder.current.stop()
    }
  }

  function togglePause() {
    const next = !paused
    // Both files leave out the same stretch, so they stay in step.
    for (const rec of [recorder.current, cameraRecorder.current]) {
      if (next && rec?.state === "recording") rec.pause()
      if (!next && rec?.state === "paused") rec.resume()
    }
    if (next) clock.pause()
    else clock.resume()
    setPaused(next)
  }

  function markMoment() {
    const atMs = clock.elapsed()
    setMarks((current) =>
      current.length < footageLimits.recordedMarks
        ? [...current, atMs]
        : current
    )
  }

  function forgetTake() {
    if (stage.name !== "review") return
    URL.revokeObjectURL(stage.url)
    if (stage.camera) URL.revokeObjectURL(stage.camera.url)
  }

  function reset() {
    forgetTake()
    cleanUp()
    setStage({ name: "intro" })
  }

  async function upload() {
    if (stage.name !== "review") return
    const { blob } = stage
    setStage({ name: "uploading", progress: 0 })
    const sent = await sendFootage({
      kitId,
      file: blob,
      contentType: videoTypeOf(blob),
      camera: stage.camera && {
        file: stage.camera.blob,
        contentType: videoTypeOf(stage.camera.blob),
      },
      name: name || recordingName(),
      source: "RECORDING",
      recordedMarksMs: marks,
      recording: recording.current ?? undefined,
      onProgress: (progress) => setStage({ name: "uploading", progress }),
    })
    forgetTake()
    if ("error" in sent) {
      toast.add({ type: "error", title: sent.error })
      setStage({ name: "intro" })
      return
    }
    await onUploaded?.(sent.footageId)
    toast.add({
      type: "success",
      title: "Recording uploaded",
      description: "We’re converting it and finding key moments.",
    })
    if (sent.cameraLost) {
      toast.add({
        type: "error",
        title: "Your camera didn’t upload",
        description: "The recording has your screen and voice only.",
      })
    }
    setOpen(false)
    setStage({ name: "intro" })
    router.refresh()
  }

  const isBusy = stage.name !== "intro" && stage.name !== "review"
  const controls = (
    <RecordingControls
      elapsedMs={elapsedMs}
      marks={marks.length}
      onMark={markMoment}
      paused={paused}
      onPause={togglePause}
      onStop={stopRecording}
      mic={mic}
      camera={camera}
      // With the whole screen shared, the preview would be in the video too.
      showCamera={surface === "browser" || surface === "window"}
    />
  )

  if (!supported) {
    return (
      <p className="text-sm text-muted-foreground">
        Screen recording works in desktop Chrome, Edge, Firefox and Safari. On
        this device, upload a video instead.
      </p>
    )
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <MonitorIcon data-icon="inline-start" />
        Record your screen
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (isBusy) return
          if (!next) reset()
          setOpen(next)
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Record your screen</DialogTitle>
            <DialogDescription>
              {stage.name === "review"
                ? "Check your recording, then upload it."
                : stage.name === "intro"
                  ? `Up to ${formatMinutes(maxDurationSeconds)}. Talk over it, and show your face if you like.`
                  : `Up to ${formatMinutes(maxDurationSeconds)}.`}
            </DialogDescription>
          </DialogHeader>

          {stage.name === "intro" && (
            <div className="flex min-w-0 flex-col gap-5">
              <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
                <li>Open your app in another tab or window first.</li>
                <li>Show one feature at a time, and pause on each screen.</li>
                <li>Move the mouse slowly; click deliberately.</li>
                <li>
                  Press <strong>Mark moment</strong> when something worth
                  showing happens.
                </li>
              </ul>
              <MicrophoneField mic={mic} />
              <CameraField camera={camera} />
            </div>
          )}

          {stage.name === "countdown" && (
            <p
              className="py-6 text-center font-mono text-5xl font-semibold"
              aria-live="assertive"
            >
              {stage.seconds}
            </p>
          )}

          {stage.name === "recording" && (
            <div className="flex flex-col gap-3">
              {pipWindow && (
                <p className="text-sm text-muted-foreground">
                  The recording controls float over your other windows, so you
                  can mark moments while you work.
                </p>
              )}
              {controls}
            </div>
          )}

          {stage.name === "review" && (
            <div className="flex flex-col gap-4">
              <ReviewPlayer
                screenUrl={stage.url}
                cameraUrl={stage.camera?.url ?? null}
              />
              <p className="text-sm text-muted-foreground">
                <span className="font-mono">
                  {formatDuration(stage.durationMs)}
                </span>
                {marks.length > 0 &&
                  ` · ${marks.length} marked ${marks.length === 1 ? "moment" : "moments"}`}
              </p>
              <Field>
                <FieldLabel htmlFor="recording-name">Name</FieldLabel>
                <Input
                  id="recording-name"
                  value={name}
                  maxLength={footageLimits.name}
                  onChange={(event) => setName(event.target.value)}
                />
              </Field>
            </div>
          )}

          {stage.name === "uploading" && (
            <Progress value={Math.round(stage.progress * 100)}>
              <ProgressLabel>Uploading your recording</ProgressLabel>
              <ProgressValue />
            </Progress>
          )}

          <DialogFooter>
            {stage.name === "intro" && (
              <Button
                type="button"
                onClick={chooseScreen}
                disabled={mic.status === "asking" || camera.status === "asking"}
              >
                <CircleIcon data-icon="inline-start" />
                Start recording
              </Button>
            )}
            {stage.name === "review" && (
              <>
                <Button type="button" variant="outline" onClick={reset}>
                  Record again
                </Button>
                <Button type="button" onClick={upload}>
                  Upload recording
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {pipWindow &&
        stage.name === "recording" &&
        createPortal(
          <div className="flex h-screen items-center justify-center p-3">
            {controls}
          </div>,
          pipWindow.document.body
        )}
    </>
  )
}

function RecordingControls({
  elapsedMs,
  marks,
  onMark,
  paused,
  onPause,
  onStop,
  mic,
  camera,
  showCamera,
}: {
  elapsedMs: number
  marks: number
  onMark: () => void
  paused: boolean
  onPause: () => void
  onStop: () => void
  mic: Microphone
  camera: Camera
  showCamera: boolean
}) {
  const lost = [
    mic.status === "lost" && {
      Icon: MicOffIcon,
      text: "Microphone disconnected: no voice from here on.",
    },
    camera.status === "lost" && {
      Icon: VideoOffIcon,
      text: "Camera disconnected: no face from here on.",
    },
  ].filter((entry) => entry !== false)

  return (
    <div className="flex w-full items-center gap-3">
      {showCamera && camera.status === "on" && camera.live && (
        <CameraPreview stream={camera.live} className="size-16" />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm font-medium">
            <span
              aria-hidden
              className={cn(
                "size-2.5 rounded-full",
                paused
                  ? "bg-muted-foreground"
                  : "animate-pulse bg-tally motion-reduce:animate-none"
              )}
            />
            {paused ? "Paused" : "Recording"}
          </span>
          {mic.status === "on" && mic.live && (
            <span className="flex min-w-0 flex-1 items-center gap-2 text-muted-foreground">
              <MicIcon className="size-4 shrink-0" aria-label="Microphone on" />
              <MicLevel analyser={mic.live.analyser} />
            </span>
          )}
          <span className="font-mono text-sm" aria-label="Time recorded">
            {formatDuration(elapsedMs)}
          </span>
        </div>
        {lost.map(({ Icon, text }) => (
          <p
            key={text}
            role="alert"
            className="flex items-center gap-2 text-xs text-destructive"
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {text}
          </p>
        ))}
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-w-0 flex-1"
            disabled={paused}
            onClick={onMark}
          >
            <FlagIcon data-icon="inline-start" />
            Mark moment{marks > 0 ? ` (${marks})` : ""}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={paused ? "Resume recording" : "Pause recording"}
            title={paused ? "Resume" : "Pause"}
            onClick={onPause}
          >
            {paused ? <PlayIcon /> : <PauseIcon />}
          </Button>
          <Button type="button" variant="destructive" onClick={onStop}>
            <SquareIcon data-icon="inline-start" />
            Stop
          </Button>
        </div>
      </div>
    </div>
  )
}
