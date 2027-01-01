import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { ApiKeyForm, hasSavedKey, skipByokWelcome } from "@/features/ai-keys"
import { isSubscribed, NewsletterCheckbox } from "@/features/newsletter"
import { getCurrentWorkspace } from "@/features/workspaces"
import { site } from "@/shared/config/site"
import { Button } from "@/shared/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card"
import { Logo } from "@/shared/ui/logo"

export const metadata: Metadata = {
  title: "Bring your own AI key",
  robots: { index: false, follow: false },
}

/**
 * Shown once after sign-up (the app layout redirects here while the
 * workspace has no key and the skip cookie isn't set). Soft gate: the key
 * can be added now or later from Settings → AI keys.
 */
export default async function WelcomePage() {
  const { user, workspace } = await getCurrentWorkspace()
  if (await hasSavedKey(workspace.id)) redirect("/dashboard")

  return (
    <main className="flex min-h-svh flex-col items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-lg flex-col gap-6">
        <div className="flex items-center gap-2.5 self-center text-lg font-semibold tracking-tight">
          <Logo className="size-9" />
          {site.name}
        </div>
        <Card className="[--card-spacing:--spacing(6)] sm:[--card-spacing:--spacing(8)]">
          <CardHeader className="gap-2 text-center">
            <CardTitle className="text-2xl font-semibold tracking-tight">
              Bring your own AI key
            </CardTitle>
            <CardDescription className="text-base">
              {site.name} is free and open source, so the AI runs on your own
              key instead of ours. Use the service you like: you pay it only for
              what you use, and a typical video costs a few cents. You can
              change or remove the key anytime in Settings.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <ApiKeyForm redirectTo="/dashboard" />
            <NewsletterCheckbox initialValue={await isSubscribed(user.email)} />
            <form action={skipByokWelcome} className="self-center">
              <Button type="submit" variant="ghost">
                I’ll do it later
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
