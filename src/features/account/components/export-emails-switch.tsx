"use client"

import { useState, useTransition } from "react"

import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
} from "@/shared/ui/field"
import { Switch } from "@/shared/ui/switch"
import { toast } from "@/shared/ui/toast"

import { updateExportEmails } from "../actions"

/** Saves as soon as it flips, and flips back if the save fails. */
export function ExportEmailsSwitch({
  initialValue,
}: {
  initialValue: boolean
}) {
  const [checked, setChecked] = useState(initialValue)
  const [isSaving, startTransition] = useTransition()

  const save = (value: boolean) => {
    setChecked(value)
    startTransition(async () => {
      const result = await updateExportEmails(value)
      if (result.ok) {
        toast.add({
          type: "success",
          title: value ? "Export emails are on" : "Export emails are off",
        })
      } else {
        setChecked(!value)
        toast.add({ type: "error", title: result.error.message })
      }
    })
  }

  return (
    <Field orientation="horizontal" data-disabled={isSaving ? true : undefined}>
      <Switch
        id="export-emails"
        // Named in the server's HTML too, not only once the page hydrates.
        aria-labelledby="export-emails-label"
        checked={checked}
        disabled={isSaving}
        onCheckedChange={save}
      />
      <FieldContent>
        <FieldLabel id="export-emails-label" htmlFor="export-emails">
          Your exports
        </FieldLabel>
        <FieldDescription>
          When a video you exported is ready to download, or if it couldn’t be
          exported.
        </FieldDescription>
      </FieldContent>
    </Field>
  )
}
