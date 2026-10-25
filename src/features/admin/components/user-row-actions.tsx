"use client"

import { UserCheckIcon, UserXIcon } from "lucide-react"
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

import { deactivateUser, reactivateUser } from "../actions"

/**
 * Users tab row: Deactivate (after a confirmation) or Reactivate. Not
 * rendered for admins, who can't be deactivated.
 */
export function UserRowActions({
  userId,
  name,
  deactivated,
}: {
  userId: string
  name: string
  deactivated: boolean
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const run = (action: "deactivate" | "reactivate") => {
    startTransition(async () => {
      const result =
        action === "deactivate"
          ? await deactivateUser(userId)
          : await reactivateUser(userId)
      if (result.ok) {
        toast.add({
          type: "success",
          title: `${name} ${action === "deactivate" ? "deactivated" : "reactivated"}`,
        })
        router.refresh()
      } else {
        toast.add({ type: "error", title: result.error.message })
      }
    })
  }

  if (deactivated) {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={() => run("reactivate")}
        disabled={isPending}
      >
        {isPending ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <UserCheckIcon data-icon="inline-start" />
        )}
        Reactivate
      </Button>
    )
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={<Button variant="outline" size="sm" disabled={isPending} />}
      >
        {isPending ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <UserXIcon data-icon="inline-start" />
        )}
        Deactivate
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Deactivate {name}?</AlertDialogTitle>
          <AlertDialogDescription>
            They’re signed out everywhere and can’t sign in again until you
            reactivate the account. Their workspaces, clips and videos are
            kept.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => run("deactivate")}
          >
            Deactivate
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
