import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table"

import { formatDateTime } from "../lib/format"

/** Logs tab: entries as the sentences written when they happened. */
export function AuditLogTable({
  entries,
}: {
  entries: { id: string; createdAt: Date; actorName: string; message: string }[]
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>When</TableHead>
          <TableHead>Who</TableHead>
          <TableHead>What happened</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {entries.map((entry) => (
          <TableRow key={entry.id}>
            <TableCell className="text-muted-foreground">
              <time dateTime={entry.createdAt.toISOString()}>
                {formatDateTime(entry.createdAt)}
              </time>
            </TableCell>
            <TableCell>{entry.actorName}</TableCell>
            <TableCell className="whitespace-normal">{entry.message}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
