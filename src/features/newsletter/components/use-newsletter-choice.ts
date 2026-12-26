"use client"

import { useState, useTransition } from "react"

import { toast } from "@/shared/ui/toast"

import { chooseNewsletter } from "../actions"

/** Saves as soon as it changes, and changes back if the save fails. */
export function useNewsletterChoice(
  initialValue: boolean,
  source: "settings" | "welcome"
) {
  const [checked, setChecked] = useState(initialValue)
  const [isSaving, startTransition] = useTransition()

  const save = (subscribed: boolean) => {
    setChecked(subscribed)
    startTransition(async () => {
      const result = await chooseNewsletter({ subscribed, source })
      if (result.ok) {
        toast.add({
          type: "success",
          title: subscribed
            ? "You’re on the newsletter"
            : "You’re off the newsletter",
        })
      } else {
        setChecked(!subscribed)
        toast.add({ type: "error", title: result.error.message })
      }
    })
  }

  return { checked, isSaving, save }
}
