import "server-only"

import { db } from "@/shared/db"
import type { MaintenanceTask } from "@/shared/jobs/worker"

/**
 * Anti-abuse counters (ours and Better Auth's) outlive their longest window
 * (one day) by a day, then go. Better Auth's are keyed by IP address in
 * clear, so they must not pile up forever. The Privacy Policy states these
 * periods: change both together.
 */
export const COUNTER_RETENTION_MS = 2 * 24 * 60 * 60 * 1000

/**
 * Deletes data whose time is up: anti-abuse counters older than two days,
 * expired sessions and expired sign-in links. Returns the counts.
 */
export async function purgeExpiredData(now: Date = new Date()) {
  const cutoff = new Date(now.getTime() - COUNTER_RETENTION_MS)
  const [buckets, authCounters, sessions, verifications] =
    await db.$transaction([
      db.rateLimitBucket.deleteMany({ where: { windowStart: { lt: cutoff } } }),
      db.rateLimit.deleteMany({
        where: { lastRequest: { lt: BigInt(cutoff.getTime()) } },
      }),
      db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
      db.verification.deleteMany({ where: { expiresAt: { lt: now } } }),
    ])
  return {
    counters: buckets.count + authCounters.count,
    sessions: sessions.count,
    verifications: verifications.count,
  }
}

export const retentionMaintenance: MaintenanceTask[] = [
  {
    name: "retention.purge-expired-data",
    everyMs: 6 * 60 * 60 * 1000,
    run: async () => {
      const { counters, sessions, verifications } = await purgeExpiredData()
      if (counters + sessions + verifications > 0) {
        console.info(
          `[maintenance] purged ${counters} counter(s), ${sessions} session(s), ${verifications} sign-in link(s)`
        )
      }
    },
  },
]
