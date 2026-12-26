"use client"

import { Checkbox } from "@/shared/ui/checkbox"
import { Field, FieldLabel } from "@/shared/ui/field"

import { useNewsletterChoice } from "./use-newsletter-choice"

/**
 * On the welcome page. Never ticked for them: consent to a newsletter has
 * to be a choice the person makes (GDPR, recital 32).
 */
export function NewsletterCheckbox({
  initialValue,
}: {
  initialValue: boolean
}) {
  const { checked, isSaving, save } = useNewsletterChoice(
    initialValue,
    "welcome"
  )
  return (
    <Field orientation="horizontal" data-disabled={isSaving ? true : undefined}>
      <Checkbox
        id="newsletter"
        aria-labelledby="newsletter-label"
        checked={checked}
        disabled={isSaving}
        onCheckedChange={save}
      />
      <FieldLabel
        id="newsletter-label"
        htmlFor="newsletter"
        className="font-normal text-muted-foreground"
      >
        Email me when there’s something new in LamaLama. You can stop anytime.
      </FieldLabel>
    </Field>
  )
}
