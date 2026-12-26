import { redirect } from "next/navigation"

import { requireUser } from "@/features/auth"
import { getExportLocation } from "@/features/exports"
import { activateWorkspace } from "@/features/workspaces"

/**
 * The link in the export emails: opens the clip or video with the export
 * dialog showing, in its own workspace even if another one was active.
 * Deleted or not theirs: the list of videos.
 */
export async function GET(
  _request: Request,
  context: RouteContext<"/exports/[exportId]">
) {
  const { exportId } = await context.params
  const { user } = await requireUser()
  const found = await getExportLocation(user.id, exportId)
  if (!found || !(await activateWorkspace(found.workspaceId))) {
    redirect("/videos")
  }

  const query = new URLSearchParams({ export: found.shape })
  if (found.footage) {
    const { id, brandKitId } = found.footage
    redirect(`/brand-kits/${brandKitId}/footage/${id}?${query}`)
  }
  const project = found.project
  if (!project) redirect("/videos")
  // A one-clip video is edited in the clip editor (see /videos/[videoId]).
  if (project.clips.length === 1) {
    query.set("video", project.id)
    redirect(
      `/brand-kits/${project.brandKitId}/footage/${project.clips[0]!.footageId}?${query}`
    )
  }
  redirect(`/videos/${project.id}?${query}`)
}
