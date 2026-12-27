"use client"

import {
  CrosshairIcon,
  PlusIcon,
  RotateCcwIcon,
  ScanSearchIcon,
  TrashIcon,
} from "lucide-react"

import {
  noZooms,
  zoomLevel,
  zoomLimits,
  zoomStrengths,
  type AutoZooms,
  type ZoomItem,
  type Zooms,
  type ZoomStrength,
} from "@/shared/motion"
import { Button } from "@/shared/ui/button"
import { Field, FieldDescription, FieldLabel } from "@/shared/ui/field"
import { Spinner } from "@/shared/ui/spinner"
import { Switch } from "@/shared/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/shared/ui/toggle-group"

import { formatTimecode } from "../lib/format"
import { PanelHeading, SliderField } from "./editor-panels"

const strengthLabels: Record<ZoomStrength, string> = {
  soft: "Soft",
  medium: "Medium",
  strong: "Strong",
}

/** Zooms on the action: all of them, or the one picked on the timeline. */
export function ZoomPanel({
  zooms,
  found,
  searching,
  finding,
  selectedId,
  playheadMs,
  picking,
  onFind,
  onChange,
  onAdd,
  onUpdate,
  onRemove,
  onTogglePick,
  onDone,
}: {
  zooms: Zooms | undefined
  /** What the worker found; null = it hasn't looked in this clip. */
  found: AutoZooms | null
  /** The worker is looking now. */
  searching: boolean
  /** Asking it to look. */
  finding: boolean
  selectedId: string | null
  /** In footage time. */
  playheadMs: number
  picking: boolean
  onFind: () => void
  onChange: (zooms: Zooms, control: string) => void
  onAdd: () => void
  onUpdate: (item: ZoomItem, control: string) => void
  onRemove: (id: string) => void
  onTogglePick: () => void
  onDone: () => void
}) {
  const current = zooms ?? { ...noZooms, enabled: false }
  const selected = current.items.find((item) => item.id === selectedId)

  if (selected && current.enabled) {
    const at = Math.round(playheadMs)
    const canStart = at <= selected.endMs - zoomLimits.minMs
    const canEnd = at >= selected.startMs + zoomLimits.minMs
    return (
      <div className="flex flex-col gap-6">
        <PanelHeading
          title={`Zoom at ${formatTimecode(selected.startMs)}`}
          description={`The camera goes in here and comes back out at ${formatTimecode(selected.endMs)}.`}
        />
        <SliderField
          label="Zoom"
          value={zoomLevel(selected, current.strength)}
          {...zoomLimits.level}
          step={0.05}
          format={(value) => `${value.toFixed(2)}×`}
          onChange={(zoom) => onUpdate({ ...selected, zoom }, "level")}
        />
        <Field>
          <span className="text-sm font-medium">Where it looks</span>
          <Button
            type="button"
            variant={picking ? "default" : "outline"}
            aria-pressed={picking}
            onClick={onTogglePick}
          >
            <CrosshairIcon data-icon="inline-start" />
            {picking ? "Click the video" : "Pick on video"}
          </Button>
        </Field>
        <Field>
          <span className="text-sm font-medium">
            At the playhead ({formatTimecode(playheadMs)})
          </span>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={!canStart}
              onClick={() => onUpdate({ ...selected, startMs: at }, "start")}
            >
              Start here
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!canEnd}
              onClick={() => onUpdate({ ...selected, endMs: at }, "end")}
            >
              End here
            </Button>
          </div>
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={onDone}>
            Done
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onRemove(selected.id)}
          >
            <TrashIcon data-icon="inline-start" />
            Remove zoom
          </Button>
        </div>
      </div>
    )
  }

  const available = found?.items ?? []
  const ready = found !== null && !found.pending
  const changed =
    ready &&
    available.length > 0 &&
    zooms !== undefined &&
    JSON.stringify(zooms.items) !== JSON.stringify(available)

  return (
    <div className="flex flex-col gap-4">
      <PanelHeading
        title="Zooms"
        description="The camera goes in where something happens on screen, and comes back out by itself."
      />

      {searching ? (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          <Spinner /> Looking for places to zoom in on…
        </p>
      ) : (
        !ready && (
          <Button
            type="button"
            variant="outline"
            disabled={finding}
            onClick={onFind}
          >
            {finding ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <ScanSearchIcon data-icon="inline-start" />
            )}
            Find where to zoom in
          </Button>
        )
      )}

      {(current.items.length > 0 || available.length > 0) && (
        <Field orientation="horizontal">
          <Switch
            id="zooms-on"
            checked={current.enabled}
            onCheckedChange={(enabled) =>
              onChange(
                {
                  ...current,
                  enabled,
                  items: zooms ? current.items : available,
                },
                "enabled"
              )
            }
          />
          <FieldLabel htmlFor="zooms-on">
            {current.items.length || available.length}{" "}
            {(current.items.length || available.length) === 1
              ? "zoom"
              : "zooms"}{" "}
            on the action
          </FieldLabel>
        </Field>
      )}

      {ready && available.length === 0 && current.items.length === 0 && (
        <p className="text-sm text-muted-foreground">
          We found nothing small enough to zoom in on. You can add your own.
        </p>
      )}

      {current.enabled && current.items.length > 0 && (
        <Field>
          <span className="text-sm font-medium">Strength</span>
          <ToggleGroup
            aria-label="Zoom strength"
            variant="outline"
            className="grid grid-cols-3 gap-1"
            value={[current.strength]}
            onValueChange={(values) => {
              const strength = values[0] as ZoomStrength | undefined
              if (strength) onChange({ ...current, strength }, "strength")
            }}
          >
            {zoomStrengths.map((strength) => (
              <ToggleGroupItem
                key={strength}
                value={strength}
                className="w-full"
              >
                {strengthLabels[strength]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <FieldDescription>
            Click a zoom on the timeline to change it, move it or remove it.
          </FieldDescription>
        </Field>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={current.items.length >= zoomLimits.items}
          onClick={onAdd}
        >
          <PlusIcon data-icon="inline-start" />
          Zoom in at{" "}
          <span className="font-mono">{formatTimecode(playheadMs)}</span>
        </Button>
        {changed && (
          <Button
            type="button"
            variant="ghost"
            onClick={() =>
              onChange(
                { ...current, enabled: true, items: available },
                "restore"
              )
            }
          >
            <RotateCcwIcon data-icon="inline-start" />
            Back to the ones we found
          </Button>
        )}
      </div>
    </div>
  )
}
