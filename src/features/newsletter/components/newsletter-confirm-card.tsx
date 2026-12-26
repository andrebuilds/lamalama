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

import { confirmNewsletter } from "../actions"

/**
 * Behind the link in the confirmation email. The link only opens this card
 * and the button does the work: mail scanners open every link in an email,
 * and would otherwise confirm people by themselves.
 */
export function NewsletterConfirmCard({
  token,
  email,
  confirmed,
}: {
  token: string
  email: string
  confirmed: boolean
}) {
  const [done, setDone] = useState(confirmed)
  const [isPending, startTransition] = useTransition()

  const confirm = () => {
    startTransition(async () => {
      const result = await confirmNewsletter(token)
      if (result.ok) setDone(true)
      else toast.add({ type: "error", title: result.error.message })
    })
  }

  return (
    <Card className="[--card-spacing:--spacing(6)] sm:[--card-spacing:--spacing(8)]">
      <CardHeader className="gap-2 text-center" role="status">
        <CardTitle className="text-2xl font-semibold tracking-tight">
          <h1>{done ? "You’re on the list" : "Get the newsletter?"}</h1>
        </CardTitle>
        <CardDescription className="text-base">
          {done ? (
            "We’ll write when there’s something new. Every email has a link to stop."
          ) : (
            <>
              An email when we ship something new, to{" "}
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
            onClick={confirm}
            disabled={isPending}
          >
            {isPending && <Spinner data-icon="inline-start" />}
            Confirm
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
