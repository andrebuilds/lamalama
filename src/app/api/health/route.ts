import { db } from "@/shared/db"

// Never cached or prerendered: every call checks the live process.
export const dynamic = "force-dynamic"

/**
 * Health check for the host (Railway's healthcheck path) and for the
 * post-deploy smoke test: 200 when the app answers and reaches the
 * database, 503 otherwise. It reveals nothing beyond up or down.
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
