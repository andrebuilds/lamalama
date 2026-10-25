import type { Metadata } from "next"

import { SettingSwitch } from "@/features/admin"
import { requireAdmin } from "@/features/auth"
import { getAppSettings } from "@/shared/app-settings"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card"

export const metadata: Metadata = { title: "Security · Admin" }

export default async function AdminSecurityPage() {
  await requireAdmin()
  const settings = await getAppSettings()

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Access</CardTitle>
        <CardDescription>
          Each switch is saved as soon as you flip it, and logged.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <SettingSwitch
          settingKey="signupsOpen"
          initialValue={settings.signupsOpen}
          label="Allow new sign-ups"
          description="When off, only people you add from this console, or who have an open workspace invitation, can create an account. Existing users sign in as usual."
          onMessage="New sign-ups are open"
          offMessage="New sign-ups are closed"
        />
        <SettingSwitch
          settingKey="maintenance"
          initialValue={settings.maintenance}
          label="Maintenance mode"
          description="When on, everyone except admins sees a maintenance notice instead of the app. Public share links keep working."
          onMessage="Maintenance mode is on"
          offMessage="Maintenance mode is off"
        />
      </CardContent>
    </Card>
  )
}
