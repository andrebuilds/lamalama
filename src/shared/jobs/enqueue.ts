import "server-only"

import type { PgBoss } from "pg-boss"

import { env } from "@/shared/config/env"

import { createBoss, ensureQueue } from "./boss"
import type { JobDefinition } from "./define"

// A started pg-boss reads its queue list every minute, which keeps Neon
// from scaling to zero: the sender stops after a minute with nothing sent.
const senderIdleMs = 60 * 1000

let started: Promise<PgBoss> | undefined
let sending = 0
let idleTimer: ReturnType<typeof setTimeout> | undefined

/** The app's sender: small pool, no maintenance (the worker does that). */
function sender() {
  started ??= createBoss({ max: 2, supervise: false })
    .start()
    .catch((error: unknown) => {
      started = undefined
      throw error
    })
  return started
}

// A missed wake leaves the job waiting for the 6-hour backstop, so a
// hiccup (worker restarting, private DNS not ready) gets a few more tries.
const wakeRetriesMs = [2_000, 10_000, 30_000]

/** Wakes the worker, which sleeps while the queue is empty. Never throws. */
function wakeWorker() {
  void (async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await fetch(env.WORKER_WAKE_URL, {
          method: "POST",
          signal: AbortSignal.timeout(5000),
        })
        if (response.ok) return
        throw new Error(`HTTP ${response.status}`)
      } catch (error) {
        const retryMs = wakeRetriesMs[attempt]
        if (retryMs === undefined) {
          console.warn(
            `[jobs] couldn't wake the worker at ${env.WORKER_WAKE_URL}; it checks the queue every 6 hours`,
            error
          )
          return
        }
        await new Promise((resolve) => setTimeout(resolve, retryMs))
      }
    }
  })()
}

/**
 * Queues a job for the worker. `data` is validated against the job's
 * schema here, so a bad payload fails at the caller, not in the worker.
 * `singletonKey` drops duplicates only on queues with a "stately" policy
 * (see JobQueuePolicy); returns null when a duplicate was dropped.
 */
export async function enqueue<T>(
  job: JobDefinition<T>,
  data: T,
  options: { singletonKey?: string } = {}
) {
  const payload = job.schema.parse(data)
  clearTimeout(idleTimer)
  sending++
  try {
    const boss = await sender()
    await ensureQueue(boss, job)
    const id = await boss.send(job.name, payload as object, {
      singletonKey: options.singletonKey,
    })
    wakeWorker()
    return id
  } finally {
    if (--sending === 0) {
      idleTimer = setTimeout(() => {
        closeJobSender().catch((error: unknown) =>
          console.error("[jobs] failed to stop the sender", error)
        )
      }, senderIdleMs)
      idleTimer.unref()
    }
  }
}

/** Closes the sender's connections (tests, shutdown, idle). */
export async function closeJobSender() {
  clearTimeout(idleTimer)
  // Detach first: an enqueue from here on starts a fresh sender.
  const closing = started
  started = undefined
  const boss = await closing
  await boss?.stop({ graceful: false })
}
