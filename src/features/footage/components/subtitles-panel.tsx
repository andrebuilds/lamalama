"use client"

import {
  CaptionsIcon,
  DownloadIcon,
  KeyRoundIcon,
  RotateCcwIcon,
} from "lucide-react"
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react"

import { isColourful, spokenColors } from "@/remotion/components/TextLayer"
import {
  aiProviderIds,
  aiProviders,
  type AiProviderId,
} from "@/shared/ai/providers"
import { cn } from "@/shared/lib/utils"
import {
  defaultSubtitles,
  editedLines,
  lineText,
  replaceEverywhere,
  retimeLine,
  subtitleCues,
  subtitleLimits,
  subtitleLooks,
  subtitlePositions,
  toSrt,
  toVtt,
  type ClipEdit,
  type SubtitleLine,
  type SubtitleLook,
  type SubtitlePosition,
  type SubtitleSettings,
  type Transcript,
} from "@/shared/motion"
import { Alert, AlertDescription } from "@/shared/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/shared/ui/alert-dialog"
import { Button } from "@/shared/ui/button"
import { Field, FieldLabel } from "@/shared/ui/field"
import { Input } from "@/shared/ui/input"
import { LinkButton } from "@/shared/ui/link-button"
import { Separator } from "@/shared/ui/separator"
import { Spinner } from "@/shared/ui/spinner"
import { Switch } from "@/shared/ui/switch"
import { Textarea } from "@/shared/ui/textarea"
import { toast } from "@/shared/ui/toast"
import { ToggleGroup, ToggleGroupItem } from "@/shared/ui/toggle-group"

import { formatTimecode } from "../lib/format"
import { PanelHeading, SliderField, TextColorField } from "./editor-panels"

const lookLabels: Record<SubtitleLook, string> = {
  highlight: "Highlight",
  boxed: "Box",
  pop: "Pop",
}
const positionLabels: Record<SubtitlePosition, string> = {
  top: "Top",
  middle: "Middle",
  bottom: "Bottom",
}

const transcribers = aiProviderIds
  .filter((id) => aiProviders[id].subtitles)
  .map((id) => aiProviders[id].name)
  .join(", ")
  .replace(/, ([^,]+)$/, " or $1")

/** Subtitles: made when asked for, then how they look and what they say. */
export function SubtitlesPanel({
  clipName,
  transcript,
  settings = defaultSubtitles,
  provider,
  working,
  starting,
  error,
  edit,
  durationMs,
  currentMs,
  accents,
  brandColors,
  onGenerate,
  onChange,
  onSeek,
}: {
  clipName: string
  /** What's been transcribed; null = nothing yet. */
  transcript: Transcript | null
  settings?: SubtitleSettings
  /** Whose key would transcribe; null = none of the workspace's can. */
  provider: AiProviderId | null
  /** Being transcribed now. */
  working: boolean
  /** Asking for it. */
  starting: boolean
  /** Why the last try failed. */
  error: string | null
  edit: ClipEdit
  /** The footage's length. */
  durationMs: number
  /** In the video's time. */
  currentMs: number
  accents: string[]
  brandColors: string[]
  onGenerate: () => void
  onChange: (settings: SubtitleSettings, control: string) => void
  /** In the video's time. */
  onSeek: (adMs: number) => void
}) {
  const heading = (
    <PanelHeading
      title="Subtitles"
      description="What you say, on the video. Each word lights up as it’s spoken."
    />
  )
  const status = working ? (
    <p
      role="status"
      className="flex items-center gap-2 rounded-md bg-muted/60 px-3 py-2 text-sm"
    >
      <Spinner />
      Writing down what you say. It takes about a minute, and you can keep
      editing.
    </p>
  ) : (
    error && (
      <Alert variant="destructive">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    )
  )

  if (!transcript) {
    return (
      <div className="flex flex-col gap-6">
        {heading}
        {status}
        {!working &&
          (provider ? (
            <div className="flex flex-col gap-3">
              <Button
                type="button"
                className="w-fit"
                disabled={starting}
                onClick={onGenerate}
              >
                {starting ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <CaptionsIcon data-icon="inline-start" />
                )}
                Generate subtitles
              </Button>
              <PaidNote provider={provider} />
            </div>
          ) : (
            <NoProvider />
          ))}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {heading}
      {status}
      <Field orientation="horizontal">
        <Switch
          id="subtitles-shown"
          checked={settings.shown}
          onCheckedChange={(shown) => onChange({ ...settings, shown }, "shown")}
        />
        <FieldLabel htmlFor="subtitles-shown">Show subtitles</FieldLabel>
      </Field>
      {settings.shown && (
        <LookFields
          settings={settings}
          accents={accents}
          brandColors={brandColors}
          onChange={onChange}
        />
      )}
      <Separator />
      <Lines
        // A new transcript starts from scratch.
        key={transcript.id}
        transcript={transcript}
        settings={settings}
        edit={edit}
        durationMs={durationMs}
        currentMs={currentMs}
        clipName={clipName}
        onChange={onChange}
        onSeek={onSeek}
      />
      {provider && !working && (
        <>
          <Separator />
          <AgainButton
            provider={provider}
            corrected={settings.edited?.transcriptId === transcript.id}
            starting={starting}
            onGenerate={onGenerate}
          />
        </>
      )}
    </div>
  )
}

function PaidNote({ provider }: { provider: AiProviderId }) {
  const { name, subtitles } = aiProviders[provider]
  return (
    <p className="text-sm text-muted-foreground">
      This sends the clip’s sound, and nothing else, to {name}. It runs on your
      own key: usually a few cents.
      {subtitles === "phrases" &&
        ` ${name} doesn’t say when each word is spoken, so we work it out from your pauses.`}
    </p>
  )
}

function NoProvider() {
  return (
    <div className="flex flex-col gap-3 rounded-md border p-3">
      <p className="text-sm">
        None of your keys can transcribe audio. Anthropic doesn’t offer it, so
        subtitles need a key from {transcribers}. You can keep both.
      </p>
      <LinkButton
        href="/settings/api-key"
        variant="outline"
        className="w-fit"
        icon={<KeyRoundIcon />}
      >
        Add a key
      </LinkButton>
    </div>
  )
}

/** Bright enough to read on any video: yellow, green, blue, pink, orange. */
const readyColors = ["#facc15", "#4ade80", "#38bdf8", "#f472b6", "#fb923c"]

/** Look, colour, place and size. */
function LookFields({
  settings,
  accents,
  brandColors,
  onChange,
}: {
  settings: SubtitleSettings
  accents: string[]
  brandColors: string[]
  onChange: (settings: SubtitleSettings, control: string) => void
}) {
  const colors = useMemo(
    () => spokenColors(accents, settings.color),
    [accents, settings.color]
  )
  const swatches = useMemo(
    () => [
      ...new Set([
        ...readyColors,
        ...brandColors.map((c) => c.toLowerCase()).filter(isColourful),
      ]),
    ],
    [brandColors]
  )
  return (
    <>
      <Field>
        <span className="text-sm font-medium">Look</span>
        <ToggleGroup
          aria-label="Subtitle look"
          variant="outline"
          className="grid grid-cols-3 gap-2"
          value={[settings.look]}
          onValueChange={(values) => {
            const look = values[0] as SubtitleLook | undefined
            if (look) onChange({ ...settings, look }, "look")
          }}
        >
          {subtitleLooks.map((look) => (
            <ToggleGroupItem
              key={look}
              value={look}
              className="h-auto w-full flex-col gap-1.5 p-1.5"
            >
              <span
                aria-hidden
                className={cn(
                  "flex h-10 w-full items-center justify-center rounded-sm bg-projector font-bold whitespace-pre text-white",
                  look === "pop" ? "text-3xl" : "text-xl"
                )}
              >
                {look !== "pop" && "I "}
                <span
                  className="rounded-xs"
                  style={
                    look === "boxed"
                      ? {
                          background: colors.box,
                          color: colors.onBox,
                          padding: "0 3px",
                        }
                      : { color: colors.text }
                  }
                >
                  say
                </span>
              </span>
              <span className="text-xs">{lookLabels[look]}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
      <TextColorField
        label="Spoken word colour"
        autoLabel="Brand"
        value={settings.color}
        swatches={swatches}
        onChange={(color) => onChange({ ...settings, color }, "color")}
      />
      <Field>
        <span className="text-sm font-medium">Position</span>
        <ToggleGroup
          aria-label="Subtitle position"
          variant="outline"
          className="grid grid-cols-3 gap-1"
          value={[settings.position]}
          onValueChange={(values) => {
            const position = values[0] as SubtitlePosition | undefined
            if (position) onChange({ ...settings, position }, "position")
          }}
        >
          {subtitlePositions.map((position) => (
            <ToggleGroupItem key={position} value={position} className="w-full">
              {positionLabels[position]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
      <SliderField
        label="Size"
        value={settings.size}
        {...subtitleLimits.size}
        step={0.05}
        format={(value) => `${Math.round(value * 100)}%`}
        onChange={(size) => onChange({ ...settings, size }, "size")}
      />
    </>
  )
}

/** What's said, line by line: fix it, fix it everywhere, take it away. */
function Lines({
  transcript,
  settings,
  edit,
  durationMs,
  currentMs,
  clipName,
  onChange,
  onSeek,
}: {
  transcript: Transcript
  settings: SubtitleSettings
  edit: ClipEdit
  durationMs: number
  currentMs: number
  clipName: string
  onChange: (settings: SubtitleSettings, control: string) => void
  onSeek: (adMs: number) => void
}) {
  const lines = editedLines(settings, transcript)
  const cues = useMemo(
    () => subtitleCues(lines, edit, durationMs),
    [lines, edit, durationMs]
  )
  const startOf = useMemo(
    () => new Map(cues.map((cue) => [cue.index, cue.startMs])),
    [cues]
  )
  const active =
    cues.find((cue) => currentMs >= cue.startMs && currentMs < cue.endMs)
      ?.index ?? -1

  function save(next: SubtitleLine[], control: string) {
    onChange(
      { ...settings, edited: { transcriptId: transcript.id, lines: next } },
      control
    )
  }

  // Rows only render when they change: the playhead moves ten times a
  // second, and a long clip has hundreds.
  const latest = useRef({ lines, save, onSeek })
  useEffect(() => {
    latest.current = { lines, save, onSeek }
  })
  const commitLine = useCallback((index: number, text: string) => {
    const { lines, save } = latest.current
    const line = lines[index]
    if (!line || text === lineText(line)) return
    const fixed = retimeLine(line, text)
    save(
      fixed
        ? lines.map((other, i) => (i === index ? fixed : other))
        : lines.filter((_, i) => i !== index),
      `line:${line.words[0]!.startMs}:${text}`
    )
  }, [])
  const seekLine = useCallback((adMs: number) => {
    latest.current.onSeek(adMs)
  }, [])

  // Keeps the line being said in view, in the list alone.
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    const box = list.current
    const row = box?.children[active] as HTMLElement | undefined
    if (!box || !row || box.contains(document.activeElement)) return
    const top = row.offsetTop - box.offsetTop
    if (
      top < box.scrollTop ||
      top + row.offsetHeight > box.scrollTop + box.clientHeight
    ) {
      box.scrollTop = top - box.clientHeight / 3
    }
  }, [active])

  function download(format: "srt" | "vtt") {
    const text = format === "srt" ? toSrt(cues) : toVtt(cues)
    const url = URL.createObjectURL(
      new Blob([text], {
        type: format === "srt" ? "application/x-subrip" : "text/vtt",
      })
    )
    const link = document.createElement("a")
    link.href = url
    link.download = `${clipName.replace(/[\\/:*?"<>|]+/g, " ").trim() || "subtitles"}.${format}`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <section className="flex flex-col gap-3" aria-labelledby="lines-heading">
        <div className="flex flex-col gap-1">
          <h3 id="lines-heading" className="text-sm font-medium">
            What you say
          </h3>
          <p className="text-sm text-muted-foreground">
            Click a line to fix it. Empty it to take it away.
          </p>
        </div>
        {lines.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            You took every line away. Undo brings them back.
          </p>
        ) : (
          <ul
            ref={list}
            className="flex max-h-80 flex-col gap-1 overflow-y-auto rounded-md border p-1"
          >
            {lines.map((line, i) => (
              <LineRow
                key={`${line.words[0]!.startMs}-${i}`}
                index={i}
                text={lineText(line)}
                startMs={startOf.get(i) ?? null}
                active={i === active}
                onCommit={commitLine}
                onSeek={seekLine}
              />
            ))}
          </ul>
        )}
      </section>
      <ReplaceAll lines={lines} onReplace={save} />
      <Field>
        <span className="text-sm font-medium">Download</span>
        <div className="grid grid-cols-2 gap-2">
          {(["srt", "vtt"] as const).map((format) => (
            <Button
              key={format}
              type="button"
              variant="outline"
              disabled={cues.length === 0}
              onClick={() => download(format)}
            >
              <DownloadIcon data-icon="inline-start" />
              {format.toUpperCase()}
            </Button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          For YouTube, LinkedIn and the like. The times follow your cuts.
        </p>
      </Field>
    </>
  )
}

const LineRow = memo(function LineRow({
  index,
  text,
  startMs,
  active,
  onCommit,
  onSeek,
}: {
  index: number
  text: string
  /** In the video; null when that part is cut. */
  startMs: number | null
  active: boolean
  onCommit: (index: number, text: string) => void
  onSeek: (adMs: number) => void
}) {
  const cut = startMs === null
  const time = cut ? "cut" : formatTimecode(startMs)
  return (
    <li
      aria-current={active || undefined}
      className={cn(
        "flex items-start gap-1 rounded-sm",
        active && "bg-accent",
        cut && "opacity-60"
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-14 shrink-0 justify-start px-1.5 font-mono text-xs text-muted-foreground"
        disabled={cut}
        aria-label={cut ? "Cut from the video" : `Go to ${time}`}
        onClick={() => !cut && onSeek(startMs)}
      >
        {time}
      </Button>
      <Textarea
        // Undo, or a change everywhere, puts the new text in.
        key={text}
        defaultValue={text}
        rows={1}
        aria-label={cut ? `Cut line: ${text}` : `Line at ${time}`}
        className="min-h-8 resize-none border-transparent bg-transparent px-1.5 py-1 shadow-none md:text-sm dark:bg-transparent"
        onFocus={() => !cut && onSeek(startMs)}
        onBlur={(event) => onCommit(index, event.currentTarget.value.trim())}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault()
            event.currentTarget.blur()
          } else if (event.key === "Escape") {
            event.currentTarget.value = text
            event.currentTarget.blur()
          }
        }}
      />
    </li>
  )
})

/** The same mistake in every line (names, mostly), fixed at once. */
function ReplaceAll({
  lines,
  onReplace,
}: {
  lines: SubtitleLine[]
  onReplace: (lines: SubtitleLine[], control: string) => void
}) {
  const id = useId()
  const [find, setFind] = useState("")
  const [replacement, setReplacement] = useState("")
  const { count } = useMemo(
    () => replaceEverywhere(lines, find, ""),
    [lines, find]
  )

  return (
    <form
      className="flex flex-col gap-3"
      aria-labelledby={`${id}-title`}
      onSubmit={(event) => {
        event.preventDefault()
        if (count === 0) return
        const next = replaceEverywhere(lines, find, replacement.trim())
        onReplace(next.lines, `replace:${find}:${replacement}:${Math.random()}`)
        toast.add({
          type: "success",
          title:
            next.count === 1
              ? "Changed in 1 place"
              : `Changed in ${next.count} places`,
        })
        setFind("")
        setReplacement("")
      }}
    >
      <h3 id={`${id}-title`} className="text-sm font-medium">
        Change a word everywhere
      </h3>
      <div className="grid grid-cols-2 gap-2">
        <Field className="gap-1.5">
          <FieldLabel htmlFor={`${id}-find`}>It wrote</FieldLabel>
          <Input
            id={`${id}-find`}
            value={find}
            maxLength={60}
            autoComplete="off"
            onChange={(event) => setFind(event.target.value)}
          />
        </Field>
        <Field className="gap-1.5">
          <FieldLabel htmlFor={`${id}-with`}>Change to</FieldLabel>
          <Input
            id={`${id}-with`}
            value={replacement}
            maxLength={60}
            autoComplete="off"
            onChange={(event) => setReplacement(event.target.value)}
          />
        </Field>
      </div>
      <Button
        type="submit"
        variant="outline"
        className="w-fit"
        disabled={count === 0 || !replacement.trim()}
      >
        {find.trim() && count === 0
          ? "Not found"
          : count > 0
            ? `Change ${count === 1 ? "1 place" : `${count} places`}`
            : "Change everywhere"}
      </Button>
    </form>
  )
}

/** Makes them again, after saying what it costs. */
function AgainButton({
  provider,
  corrected,
  starting,
  onGenerate,
}: {
  provider: AiProviderId
  corrected: boolean
  starting: boolean
  onGenerate: () => void
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            className="w-fit"
            disabled={starting}
          />
        }
      >
        <RotateCcwIcon data-icon="inline-start" />
        Generate again
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Generate the subtitles again?</AlertDialogTitle>
          <AlertDialogDescription>
            {corrected &&
              "The corrections you made to the words will be replaced. The look stays. "}
            This sends the clip’s sound to {aiProviders[provider].name} again,
            on your own key.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep these</AlertDialogCancel>
          <AlertDialogAction onClick={onGenerate}>
            Generate again
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
