import { db } from "@/shared/db"

// Never cached or prerendered: every call checks the live database.
export const dynamic = "force-dynamic"

/**
 * Checks that the app reaches its database: 200 when it does, 503
 * otherwise. For one-off checks only (the post-deploy smoke test): every
 * call wakes Neon for at least 5 billed minutes, so never point a periodic
 * healthcheck or an uptime monitor at it. Those use /api/health.
 */
export async function GET() {
  const headers = { "Cache-Control": "no-store" }
  try {
    await db.$queryRaw`SELECT 1`
    return Response.json({ status: "ok" }, { headers })
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503, headers })
  }
}
