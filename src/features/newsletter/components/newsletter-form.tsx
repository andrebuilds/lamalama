"use client"

import { MailCheckIcon } from "lucide-react"
import Link from "next/link"
import { useState, useTransition } from "react"

import { Button } from "@/shared/ui/button"
import { Field, FieldError, FieldLabel } from "@/shared/ui/field"
import { Input } from "@/shared/ui/input"
import { Spinner } from "@/shared/ui/spinner"

import { requestNewsletter } from "../actions"

/** On the changelog page, for people without an account too. */
export function NewsletterForm() {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const email = String(data.get("email") ?? "").trim()
    startTransition(async () => {
      const result = await requestNewsletter({
        email,
        website: String(data.get("website") ?? ""),
      })
      if (result.ok) setSentTo(email)
      else setError(result.error.message)
    })
  }

  return (
    <section
      aria-labelledby="newsletter-title"
      className="mt-8 max-w-3xl rounded-lg border bg-card p-5 shadow-sm sm:p-6"
    >
      <h2 id="newsletter-title" className="font-semibold">
        Get these by email
      </h2>
      {/* Always in the page, so screen readers announce what appears in it. */}
      <div role="status">
        {sentTo && (
          <p className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
            <MailCheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              Check your inbox: we sent a link to{" "}
              <span className="font-medium break-all text-foreground">
                {sentTo}
              </span>{" "}
              to confirm it’s you. Nothing there? You may be on the list
              already.
            </span>
          </p>
        )}
      </div>
      {!sentTo && (
        <form onSubmit={submit} noValidate className="mt-1">
          <p className="text-sm text-muted-foreground">
            An email when we ship something new. No tracking, and you can leave
            anytime. See the{" "}
            <Link
              href="/privacy"
              className="underline underline-offset-4 hover:text-foreground"
            >
              Privacy Policy
            </Link>
            .
          </p>
          <Field className="mt-4" data-invalid={error ? true : undefined}>
            <FieldLabel htmlFor="newsletter-email">Email</FieldLabel>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="newsletter-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "newsletter-error" : undefined}
                onChange={() => setError(null)}
              />
              <Button type="submit" disabled={isPending} className="h-9">
                {isPending && <Spinner data-icon="inline-start" />}
                Subscribe
              </Button>
            </div>
            {error && <FieldError id="newsletter-error">{error}</FieldError>}
          </Field>
          {/* A trap for bots: people never see or reach it. */}
          <div aria-hidden className="hidden">
            <input name="website" tabIndex={-1} autoComplete="off" />
          </div>
        </form>
      )}
    </section>
  )
}
