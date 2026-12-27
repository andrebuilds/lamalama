"use client"

import { useRef, useState } from "react"

import { cn } from "@/shared/lib/utils"
import {
  zoomLevel,
  zoomLimits,
  type ZoomItem,
  type Zooms,
} from "@/shared/motion"

import { formatTimecode } from "../lib/format"

type Span = { startMs: number; endMs: number }
type Mode = "move" | "start" | "end"

/**
 * The zooms under the video, in footage time: drag one to move it, its
 * edges to change when it starts and ends. Arrow keys nudge (Shift: 1s).
 */
export function ZoomTrack({
  zooms,
  durationMs,
  selectedId,
  snapTo,
  rowClass,
  labelClass,
  onSelect,
  onChange,
}: {
  zooms: Zooms | undefined
  durationMs: number
  selectedId: string | null
  snapTo: number[]
  rowClass: string
  labelClass: string
  onSelect?: (id: string) => void
  /** Omit = read-only. */
  onChange?: (item: ZoomItem) => void
}) {
  const areaRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{
    item: ZoomItem
    mode: Mode
    startX: number
    moved: boolean
  } | null>(null)
  const justDragged = useRef(false)
  const [preview, setPreview] = useState<(Span & { id: string }) | null>(null)
  const items = zooms?.enabled ? zooms.items : []
  if (!onChange && items.length === 0) return null

  const percent = (ms: number) => `${(ms / durationMs) * 100}%`

  /** Where a zoom goes for a drag of `dx` px, stopping at its neighbours. */
  function dragged(item: ZoomItem, mode: Mode, dx: number): Span {
    const width = areaRef.current?.getBoundingClientRect().width ?? 0
    const msPerPx = width > 0 ? durationMs / width : 0
    const from = Math.max(
      0,
      ...items.filter((o) => o.endMs <= item.startMs).map((o) => o.endMs)
    )
    const to = Math.min(
      durationMs,
      ...items.filter((o) => o.startMs >= item.endMs).map((o) => o.startMs)
    )
    const snap = (ms: number) =>
      snapTo.find((point) => Math.abs(point - ms) < 8 * msPerPx) ?? ms
    const between = (ms: number, low: number, high: number) =>
      Math.round(Math.min(high, Math.max(low, ms)))
    const delta = dx * msPerPx
    if (mode === "start") {
      const startMs = between(
        snap(item.startMs + delta),
        from,
        item.endMs - zoomLimits.minMs
      )
      return { startMs, endMs: item.endMs }
    }
    if (mode === "end") {
      const endMs = between(
        snap(item.endMs + delta),
        item.startMs + zoomLimits.minMs,
        to
      )
      return { startMs: item.startMs, endMs }
    }
    const length = item.endMs - item.startMs
    const startMs = between(snap(item.startMs + delta), from, to - length)
    return { startMs, endMs: startMs + length }
  }

  const handlers = (item: ZoomItem, mode: Mode) => ({
    onPointerDown: (event: React.PointerEvent) => {
      if (!onChange) return
      event.stopPropagation()
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { item, mode, startX: event.clientX, moved: false }
    },
    onPointerMove: (event: React.PointerEvent) => {
      const current = drag.current
      if (!current || current.item.id !== item.id || current.mode !== mode)
        return
      const dx = event.clientX - current.startX
      // A few pixels of slack, so a click still selects instead of moving.
      if (!current.moved && Math.abs(dx) < 4) return
      current.moved = true
      setPreview({ id: item.id, ...dragged(current.item, mode, dx) })
    },
    onPointerUp: (event: React.PointerEvent) => {
      const current = drag.current
      if (!current || current.mode !== mode) return
      drag.current = null
      setPreview(null)
      if (!current.moved) return
      justDragged.current = true // swallow the click that follows
      onChange?.({
        ...current.item,
        ...dragged(current.item, mode, event.clientX - current.startX),
      })
    },
    onPointerCancel: () => {
      drag.current = null
      setPreview(null)
    },
  })

  function nudge(event: React.KeyboardEvent, item: ZoomItem) {
    if (!onChange) return
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return
    event.preventDefault()
    const step =
      (event.shiftKey ? 1000 : 100) * (event.key === "ArrowLeft" ? -1 : 1)
    const length = item.endMs - item.startMs
    const startMs = Math.min(
      durationMs - length,
      Math.max(0, item.startMs + step)
    )
    onChange({ ...item, startMs, endMs: startMs + length })
  }

  return (
    <div className={rowClass}>
      <span className={labelClass}>Zoom</span>
      <div
        role="group"
        aria-label="Zooms"
        className="relative h-7 overflow-hidden rounded-sm bg-muted/50"
      >
        {items.length === 0 && (
          <span className="absolute inset-0 truncate px-3 text-xs leading-7 text-muted-foreground">
            {zooms && !zooms.enabled
              ? "Zooms are off. Turn them on in Camera."
              : "No zooms. Add one in Camera."}
          </span>
        )}
        <div ref={areaRef} className="absolute inset-x-3 inset-y-0">
          {items.map((item) => {
            const span = preview?.id === item.id ? preview : item
            const level = `${zoomLevel(item, zooms!.strength).toFixed(1)}×`
            const handle =
              "absolute inset-y-0 w-1.5 cursor-ew-resize sm:w-2 bg-foreground/15 hover:bg-foreground/30"
            return (
              <button
                key={item.id}
                type="button"
                data-zoom={item.id}
                aria-label={`Zoom ${level} from ${formatTimecode(item.startMs)} to ${formatTimecode(item.endMs)}`}
                aria-pressed={item.id === selectedId}
                aria-keyshortcuts={
                  onChange ? "ArrowLeft ArrowRight" : undefined
                }
                title={
                  onChange
                    ? "Drag to move · drag an edge to change its length"
                    : undefined
                }
                className={cn(
                  "absolute inset-y-0.5 touch-none truncate rounded-sm border border-chroma/40 bg-chroma-soft px-1 text-left font-mono text-xs outline-none select-none focus-visible:ring-2 focus-visible:ring-ring sm:px-2.5",
                  onChange && "cursor-grab active:cursor-grabbing",
                  item.id === selectedId && "ring-2 ring-ring"
                )}
                style={{
                  left: percent(span.startMs),
                  width: percent(span.endMs - span.startMs),
                }}
                {...handlers(item, "move")}
                onKeyDown={(event) => nudge(event, item)}
                onClick={() => {
                  if (justDragged.current) {
                    justDragged.current = false
                    return
                  }
                  onSelect?.(item.id)
                }}
              >
                {level}
                {onChange && (
                  <>
                    <span
                      aria-hidden
                      data-edge="start"
                      className={cn(handle, "left-0")}
                      {...handlers(item, "start")}
                    />
                    <span
                      aria-hidden
                      data-edge="end"
                      className={cn(handle, "right-0")}
                      {...handlers(item, "end")}
                    />
                  </>
                )}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
