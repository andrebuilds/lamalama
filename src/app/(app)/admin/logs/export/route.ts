import { listAllAuditLog, toCsv } from "@/features/admin"
import { requireApiAdmin } from "@/features/auth"

/** The whole audit log as CSV. 401 signed out, 403 for non-admins. */
export async function GET() {
  const { response } = await requireApiAdmin()
  if (response) return response

  const entries = await listAllAuditLog()
  const csv = toCsv([
    ["Time (UTC)", "Actor", "Actor ID", "Action", "Target ID", "Message"],
    ...entries.map((entry) => [
      entry.createdAt,
      entry.actorName,
      entry.actorId,
      entry.action,
      entry.targetId,
      entry.message,
    ]),
  ])
  const day = new Date().toISOString().slice(0, 10)

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="lamalama-audit-log-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  })
}
