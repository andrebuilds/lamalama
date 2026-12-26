// Never cached or prerendered: every call checks the live process.
export const dynamic = "force-dynamic"

/**
 * Health check for the host (Railway's healthcheck path): 200 when the app
 * answers.
 *
 * It must never touch the database. Railway keeps calling it after the
 * deploy, every 30 seconds, and Neon suspends the database (and stops
 * billing its compute) only after 5 minutes without queries: a single
 * `SELECT 1` here keeps it up, and billed, around the clock. The database
 * has its own check, /api/health/database.
 */
export function GET() {
  return Response.json(
    { status: "ok" },
    { headers: { "Cache-Control": "no-store" } }
  )
}
