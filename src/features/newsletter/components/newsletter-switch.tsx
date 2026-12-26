"use client"

import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
} from "@/shared/ui/field"
import { Switch } from "@/shared/ui/switch"

import { useNewsletterChoice } from "./use-newsletter-choice"

/** Settings → Emails: the newsletter, on or off. */
export function NewsletterSwitch({ initialValue }: { initialValue: boolean }) {
  const { checked, isSaving, save } = useNewsletterChoice(
    initialValue,
    "settings"
  )
  return (
    <Field orientation="horizontal" data-disabled={isSaving ? true : undefined}>
      <Switch
        id="newsletter"
        // Named in the server's HTML too, not only once the page hydrates.
        aria-labelledby="newsletter-label"
        checked={checked}
        disabled={isSaving}
        onCheckedChange={save}
      />
      <FieldContent>
        <FieldLabel id="newsletter-label" htmlFor="newsletter">
          Newsletter
        </FieldLabel>
        <FieldDescription>
          What’s new in LamaLama, when we ship something worth telling.
        </FieldDescription>
      </FieldContent>
    </Field>
  )
}
