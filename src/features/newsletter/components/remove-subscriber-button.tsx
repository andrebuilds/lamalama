"use client"

import { Trash2Icon } from "lucide-react"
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

import { removeNewsletterSubscriber } from "../admin-actions"

export function RemoveSubscriberButton({
  id,
  email,
}: {
  id: string
  email: string
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const remove = () =>
    startTransition(async () => {
      const result = await removeNewsletterSubscriber(id)
      if (result.ok) {
        toast.add({ type: "success", title: `${email} removed` })
        router.refresh()
      } else toast.add({ type: "error", title: result.error.message })
    })

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            aria-label={`Remove ${email}`}
            disabled={isPending}
          />
        }
      >
        {isPending ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <Trash2Icon data-icon="inline-start" />
        )}
        Remove
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {email}?</AlertDialogTitle>
          <AlertDialogDescription>
            The address is deleted from the newsletter, here and in Resend,
            along with what it was sent. Their account, if they have one, isn’t
            touched, and they can sign up again.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={remove}>
            Remove
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
