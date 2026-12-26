import "server-only"

import { newsletterRetention } from "@/shared/config/limits"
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
 * expired sessions and sign-in links, newsletter requests nobody confirmed
 * and people who left the newsletter. Returns the counts.
 */
export async function purgeExpiredData(now: Date = new Date()) {
  const cutoff = new Date(now.getTime() - COUNTER_RETENTION_MS)
  const before = (ms: number) => new Date(now.getTime() - ms)
  const [buckets, authCounters, sessions, verifications, subscribers] =
    await db.$transaction([
      db.rateLimitBucket.deleteMany({ where: { windowStart: { lt: cutoff } } }),
      db.rateLimit.deleteMany({
        where: { lastRequest: { lt: BigInt(cutoff.getTime()) } },
      }),
      db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
      db.verification.deleteMany({ where: { expiresAt: { lt: now } } }),
      db.newsletterSubscriber.deleteMany({
        where: {
          OR: [
            {
              confirmedAt: null,
              requestedAt: { lt: before(newsletterRetention.pendingMs) },
            },
            { unsubscribedAt: { lt: before(newsletterRetention.leftMs) } },
          ],
        },
      }),
    ])
  return {
    counters: buckets.count + authCounters.count,
    sessions: sessions.count,
    verifications: verifications.count,
    subscribers: subscribers.count,
  }
}

export const retentionMaintenance: MaintenanceTask[] = [
  {
    name: "retention.purge-expired-data",
    everyMs: 6 * 60 * 60 * 1000,
    run: async () => {
      const { counters, sessions, verifications, subscribers } =
        await purgeExpiredData()
      if (counters + sessions + verifications + subscribers > 0) {
        console.info(
          `[maintenance] purged ${counters} counter(s), ${sessions} session(s), ${verifications} sign-in link(s), ${subscribers} newsletter address(es)`
        )
      }
    },
  },
]
