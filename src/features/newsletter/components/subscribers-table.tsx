import { formatDate } from "@/features/admin"
import { Badge } from "@/shared/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table"

import type { SubscriberRow } from "../queries"
import { sourceLabels, stateLabels } from "./labels"
import { RemoveSubscriberButton } from "./remove-subscriber-button"

/** Who asked for the newsletter: where, when, and if they're on the list. */
export function SubscribersTable({
  subscribers,
}: {
  subscribers: SubscriberRow[]
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Email</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Signed up from</TableHead>
          <TableHead>When</TableHead>
          <TableHead>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {subscribers.map(({ id, email, state, source, requestedAt }) => (
          <TableRow key={id}>
            <TableCell className="font-medium">{email}</TableCell>
            <TableCell>
              <Badge variant={stateLabels[state].variant}>
                {stateLabels[state].text}
              </Badge>
            </TableCell>
            <TableCell className="text-muted-foreground">
              {sourceLabels[source] ?? source}
            </TableCell>
            <TableCell className="text-muted-foreground">
              {formatDate(requestedAt)}
            </TableCell>
            <TableCell className="text-right">
              <RemoveSubscriberButton id={id} email={email} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
