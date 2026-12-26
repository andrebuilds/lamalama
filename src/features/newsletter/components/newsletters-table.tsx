import Link from "next/link"

import { formatDateTime } from "@/features/admin"
import { Badge } from "@/shared/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table"

import type { DeliveryCounts, NewsletterSummary } from "../queries"
import { statusLabels } from "./labels"

/** "12 delivered · 1 bounced · 2 not sent" */
export function deliverySummary(counts: DeliveryCounts) {
  const refused = counts.BOUNCED + counts.SUPPRESSED + counts.COMPLAINED
  return [
    [counts.DELIVERED, "delivered"],
    [counts.SENT, "on their way"],
    [refused, "refused"],
    [counts.PENDING, "not sent"],
  ]
    .filter(([count]) => count)
    .map(([count, label]) => `${count} ${label}`)
    .join(" · ")
}

/** The newsletters, newest first; each opens its own page. */
export function NewslettersTable({
  newsletters,
}: {
  newsletters: NewsletterSummary[]
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Newsletter</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Who got it</TableHead>
          <TableHead>Sent</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {newsletters.map(({ id, title, row, counts }) => {
          const status = statusLabels[row?.status ?? "NOT_SENT"]
          return (
            <TableRow key={id}>
              <TableCell>
                <Link
                  href={`/admin/newsletter/${encodeURIComponent(id)}`}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {title}
                </Link>
              </TableCell>
              <TableCell>
                <Badge variant={status.variant}>{status.text}</Badge>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {deliverySummary(counts) || "—"}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {row?.sentAt
                  ? `${formatDateTime(row.sentAt)}${row.automatic ? ", automatically" : ""}`
                  : "—"}
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
