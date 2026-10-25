"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import type { AppSettingKey } from "@/shared/app-settings"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
} from "@/shared/ui/field"
import { Switch } from "@/shared/ui/switch"
import { toast } from "@/shared/ui/toast"

import { updateSetting } from "../actions"

/**
 * One switch on the Security tab. Saves on its own as soon as it flips,
 * and flips back if the save fails.
 */
export function SettingSwitch({
  settingKey,
  initialValue,
  label,
  description,
  onMessage,
  offMessage,
}: {
  settingKey: AppSettingKey
  initialValue: boolean
  label: string
  description: string
  /** Toasts after turning it on and off. */
  onMessage: string
  offMessage: string
}) {
  const router = useRouter()
  const [checked, setChecked] = useState(initialValue)
  const [isSaving, startTransition] = useTransition()
  const id = `setting-${settingKey}`

  const save = (value: boolean) => {
    setChecked(value)
    startTransition(async () => {
      const result = await updateSetting({ key: settingKey, value })
      if (result.ok) {
        toast.add({ type: "success", title: value ? onMessage : offMessage })
        router.refresh()
      } else {
        setChecked(!value)
        toast.add({ type: "error", title: result.error.message })
      }
    })
  }

  return (
    <Field
      orientation="horizontal"
      data-disabled={isSaving ? true : undefined}
    >
      <Switch
        id={id}
        checked={checked}
        disabled={isSaving}
        onCheckedChange={save}
      />
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <FieldDescription>{description}</FieldDescription>
      </FieldContent>
    </Field>
  )
}
