"use client"

import { useState, useTransition } from "react"

import { Button } from "@/shared/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card"
import { LinkButton } from "@/shared/ui/link-button"
import { Spinner } from "@/shared/ui/spinner"
import { toast } from "@/shared/ui/toast"

import { confirmNewsletter, leaveNewsletter } from "../actions"

const texts = {
  confirm: {
    title: "Get the newsletter?",
    text: "An email when we ship something new, to",
    button: "Confirm",
    doneTitle: "You’re on the list",
    doneText:
      "We’ll write when there’s something new. Every email has a link to stop.",
  },
  leave: {
    title: "Stop the newsletter?",
    text: "We won’t send it any more to",
    button: "Unsubscribe",
    doneTitle: "You’re unsubscribed",
    doneText: "You won’t get the newsletter any more.",
  },
}

/**
 * Behind the links in the emails. The link only opens this card and the
 * button does the work: mail scanners open every link in an email, and
 * would otherwise confirm or unsubscribe people by themselves.
 */
export function NewsletterLinkCard({
  kind,
  token,
  email,
  done: initiallyDone,
}: {
  kind: "confirm" | "leave"
  token: string
  email: string
  /** Already confirmed, or already off the list. */
  done: boolean
}) {
  const [done, setDone] = useState(initiallyDone)
  const [isPending, startTransition] = useTransition()
  const text = texts[kind]

  const run = () => {
    startTransition(async () => {
      const result = await (kind === "confirm"
        ? confirmNewsletter(token)
        : leaveNewsletter(token))
      if (result.ok) setDone(true)
      else toast.add({ type: "error", title: result.error.message })
    })
  }

  return (
    <Card className="[--card-spacing:--spacing(6)] sm:[--card-spacing:--spacing(8)]">
      <CardHeader className="gap-2 text-center" role="status">
        <CardTitle className="text-2xl font-semibold tracking-tight">
          <h1>{done ? text.doneTitle : text.title}</h1>
        </CardTitle>
        <CardDescription className="text-base">
          {done ? (
            text.doneText
          ) : (
            <>
              {text.text}{" "}
              <span className="font-medium break-all text-foreground">
                {email}
              </span>
              .
            </>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {done ? (
          <LinkButton href="/changelog" variant="outline" className="w-full">
            See what’s new
          </LinkButton>
        ) : (
          <Button
            size="lg"
            className="w-full"
            onClick={run}
            disabled={isPending}
          >
            {isPending && <Spinner data-icon="inline-start" />}
            {text.button}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
