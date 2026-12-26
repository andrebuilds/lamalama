import type { NewsletterDelivery } from "@/shared/db"
import { Badge } from "@/shared/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table"

import { deliveryLabels } from "./labels"

/** Everyone a newsletter was for, and what became of it. */
export function RecipientsTable({
  recipients,
}: {
  recipients: { email: string; delivery: NewsletterDelivery }[]
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Email</TableHead>
          <TableHead>What happened</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {recipients.map(({ email, delivery }) => (
          <TableRow key={email}>
            <TableCell className="break-all whitespace-normal">
              {email}
            </TableCell>
            <TableCell>
              <Badge variant={deliveryLabels[delivery].variant}>
                {deliveryLabels[delivery].text}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
