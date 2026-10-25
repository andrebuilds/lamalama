import { ConstructionIcon, WrenchIcon } from "lucide-react"
import Link from "next/link"

import { SignOutButton } from "@/features/auth"
import { site } from "@/shared/config/site"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/shared/ui/empty"

/**
 * Shown instead of the app to everyone but admins while maintenance mode
 * is on (admin console, Security). Public share links keep working.
 */
export function MaintenanceNotice() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ConstructionIcon />
          </EmptyMedia>
          <EmptyTitle>{site.name} is down for maintenance</EmptyTitle>
          <EmptyDescription>
            We’re working on the app and will be back shortly. Your work is
            safe. Try again in a few minutes.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <SignOutButton />
        </EmptyContent>
      </Empty>
    </main>
  )
}

/** What admins see instead: the app, with a reminder at the top. */
export function MaintenanceBanner() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b bg-destructive/10 px-6 py-2.5 text-sm text-destructive md:px-8">
      <WrenchIcon className="size-4 shrink-0" aria-hidden />
      <p>Maintenance mode is on: only admins can use the app.</p>
      <Link
        href="/admin/security"
        className="font-medium underline underline-offset-4"
      >
        Turn it off
      </Link>
    </div>
  )
}
