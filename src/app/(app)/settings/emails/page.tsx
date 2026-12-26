import type { Metadata } from "next"

import { ExportEmailsSwitch, getExportEmails } from "@/features/account"
import { getCurrentWorkspace } from "@/features/workspaces"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card"

export const metadata: Metadata = { title: "Emails" }

export default async function EmailSettingsPage() {
  const { user } = await getCurrentWorkspace()
  const exportEmails = await getExportEmails(user.id)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Emails</CardTitle>
        <CardDescription>
          Choose what we write to you about. Sign-in links, invitations and
          important notices about your account always arrive.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <ExportEmailsSwitch initialValue={exportEmails} />
      </CardContent>
    </Card>
  )
}
