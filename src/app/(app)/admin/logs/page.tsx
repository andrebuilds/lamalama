import { DownloadIcon, ScrollTextIcon } from "lucide-react"
import type { Metadata } from "next"

import { AuditLogTable, listAuditLog } from "@/features/admin"
import { requireAdmin } from "@/features/auth"
import { adminLimits } from "@/shared/config/limits"
import { buttonVariants } from "@/shared/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/shared/ui/empty"

export const metadata: Metadata = { title: "Logs · Admin" }

export default async function AdminLogsPage() {
  await requireAdmin()
  const entries = await listAuditLog()

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          What admins did, newest first. The page shows the last{" "}
          {adminLimits.auditLogRows}; the CSV has everything.
        </p>
        {/* A plain link: the route answers with a file download. */}
        <a
          href="/admin/logs/export"
          download
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <DownloadIcon data-icon="inline-start" />
          Export CSV
        </a>
      </div>

      {entries.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ScrollTextIcon />
            </EmptyMedia>
            <EmptyTitle>Nothing logged yet</EmptyTitle>
            <EmptyDescription>
              Adding, deactivating or reactivating users and changing security
              settings show up here.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <AuditLogTable entries={entries} />
      )}
    </div>
  )
}
