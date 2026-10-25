import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card"

import { formatStorage } from "../lib/format"
import { activeWithinDays } from "../lib/user-status"
import type { Overview } from "../queries"

const number = new Intl.NumberFormat("en")

/** Overview tab: the numbers for the whole app, then the busiest workspaces. */
export function OverviewStats({ overview }: { overview: Overview }) {
  const stats = [
    {
      label: "Users",
      value: number.format(overview.users),
      detail: `${number.format(overview.newUsers)} new in the last 7 days`,
    },
    {
      label: "Active users",
      value: number.format(overview.activeUsers),
      detail: `Used the app in the last ${activeWithinDays} days`,
    },
    {
      label: "Deactivated",
      value: number.format(overview.deactivatedUsers),
      detail: "Can’t sign in",
    },
    {
      label: "Workspaces",
      value: number.format(overview.workspaces),
      detail: `${number.format(overview.workspacesWithKey)} with an Anthropic key`,
    },
    {
      label: "Ready clips",
      value: number.format(overview.readyClips),
      detail: "Uploaded or recorded, processed",
    },
    {
      label: "Exports this month",
      value: number.format(overview.readyExports),
      detail: `${number.format(overview.failedExports)} failed`,
    },
    {
      label: "Storage",
      value: formatStorage(overview.storageBytes),
      detail: "Clips and exports",
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((stat) => (
          <Card key={stat.label} size="sm">
            <CardHeader>
              <CardDescription>{stat.label}</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums">
                {stat.value}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {stat.detail}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Most exports this month</CardTitle>
          <CardDescription>
            The three workspaces that exported the most videos and clips.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {overview.topWorkspaces.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No exports yet this month.
            </p>
          ) : (
            <ol className="flex flex-col gap-3">
              {overview.topWorkspaces.map((workspace, index) => (
                <li key={workspace.id} className="flex items-center gap-3">
                  <span className="w-4 text-sm text-muted-foreground tabular-nums">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {workspace.name}
                  </span>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {number.format(workspace.exports)}{" "}
                    {workspace.exports === 1 ? "export" : "exports"}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
