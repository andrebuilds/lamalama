import "server-only"

import { cookies } from "next/headers"

import { requireUser } from "@/features/auth"

import { activeWorkspaceCookie } from "./lib/active-cookie"
import { ACTIVE_WORKSPACE_COOKIE } from "./queries"
import { getWorkspaceForUser } from "./service"

/**
 * Makes a workspace the active one, if the signed-in user belongs to it.
 * For route handlers that open something from an email: the link has to
 * work whichever workspace was active.
 */
export async function activateWorkspace(workspaceId: string) {
  const { user } = await requireUser()
  if (!(await getWorkspaceForUser(user.id, workspaceId))) return false
  ;(await cookies()).set(
    ACTIVE_WORKSPACE_COOKIE,
    workspaceId,
    activeWorkspaceCookie
  )
  return true
}
