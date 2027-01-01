import type { Metadata } from "next"

import { AiKeys, ApiKeyForm, listKeys } from "@/features/ai-keys"
import { can, getCurrentWorkspace } from "@/features/workspaces"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card"

export const metadata: Metadata = { title: "AI keys" }

export default async function ApiKeySettingsPage() {
  const { workspace, actions } = await getCurrentWorkspace()
  const canManage = can(actions, "apikey:manage")
  const keys = canManage ? await listKeys(workspace.id) : []

  return (
    <Card>
      <CardHeader>
        <CardTitle>AI keys</CardTitle>
        <CardDescription>
          LamaLama is bring-your-own-key: every AI feature in this workspace
          runs on the key you save here, billed to your account with that
          service. One key is enough; add a second if it unlocks something the
          first one can’t.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {canManage ? (
          <>
            {keys.length > 0 ? (
              <AiKeys keys={keys} />
            ) : (
              <p className="text-sm text-muted-foreground">
                No key saved yet, so AI features are off for everyone in this
                workspace.
              </p>
            )}
            <ApiKeyForm
              label={keys.length > 0 ? "Add or replace a key" : undefined}
            />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            You can’t manage the AI keys in this workspace. Ask the owner to add
            or update them, or to give you access.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
