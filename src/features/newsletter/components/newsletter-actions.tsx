"use client"

import { MailIcon, RotateCcwIcon, SendIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useTransition } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/shared/ui/alert-dialog"
import { Button } from "@/shared/ui/button"
import { Spinner } from "@/shared/ui/spinner"
import { toast } from "@/shared/ui/toast"

import { sendNewsletterNow, sendTestNewsletter } from "../admin-actions"

const people = (count: number) =>
  `${count} ${count === 1 ? "person" : "people"}`

/** One newsletter's buttons: Send now or Try again, and a test to yourself. */
export function NewsletterActions({
  id,
  title,
  send,
  canTest,
}: {
  id: string
  title: string
  /** What there is to do, and for how many. Null: nothing. */
  send: { kind: "first" | "retry"; count: number } | null
  canTest: boolean
}) {
  const router = useRouter()
  const [isSending, startSending] = useTransition()
  const [isTesting, startTesting] = useTransition()

  const run = () =>
    startSending(async () => {
      const result = await sendNewsletterNow(id)
      if (result.ok) {
        toast.add({ type: "success", title: "It’s on its way to Resend" })
        router.refresh()
      } else toast.add({ type: "error", title: result.error.message })
    })
  const test = () =>
    startTesting(async () => {
      const result = await sendTestNewsletter(id)
      if (result.ok) {
        toast.add({
          type: "success",
          title: `Test sent to ${result.data.email}`,
        })
      } else toast.add({ type: "error", title: result.error.message })
    })

  const retry = send?.kind === "retry"
  const Icon = retry ? RotateCcwIcon : SendIcon
  const label = retry ? "Try again" : "Send now"
  return (
    <div className="flex flex-wrap gap-2">
      {canTest && (
        <Button variant="outline" size="sm" onClick={test} disabled={isTesting}>
          {isTesting ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <MailIcon data-icon="inline-start" />
          )}
          Send me a test
        </Button>
      )}
      {send && (
        <AlertDialog>
          <AlertDialogTrigger
            render={<Button size="sm" disabled={isSending} />}
          >
            {isSending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Icon data-icon="inline-start" />
            )}
            {label}
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {retry ? "Try again" : "Send"} “{title}”?
              </AlertDialogTitle>
              <AlertDialogDescription>
                {retry
                  ? `Only to the ${people(send.count)} it never reached. Nobody gets it twice.`
                  : `It goes to ${people(send.count)} on the list, and it can’t be taken back.`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={run}>{label}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  )
}
