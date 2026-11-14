/**
 * LamaLama's job worker: a long-running Node process, next
 * to the web app, that runs background jobs from the pg-boss queue.
 *
 * Run with `npm run worker` (or `npm run dev:all` with the app). It runs
 * with the "react-server" condition so shared modules marked `server-only`
 * load outside Next.
 *
 * Neon bills compute for as long as the database is up, and suspends it
 * only after 5 minutes without queries. A worker polling the queue around
 * the clock kept it up all month, so this one sleeps (pool closed, no
 * timers) once the queue is empty. It wakes on a POST /wake, which the app
 * sends after queueing a job, and on its own every 6 hours as a backstop.
 *
 * On Railway the service has App Sleeping on: once asleep here it sends no
 * packets, so Railway stops the container (Railway bills its RAM) and
 * starts it again on the next /wake. A stopped container runs no backstop.
 */
import { createServer } from "node:http"

import type { PgBoss } from "pg-boss"

import { env } from "@/shared/config/env"
import { createBoss } from "@/shared/jobs/boss"
import {
  startMaintenance,
  startWorkers,
  type JobActivity,
} from "@/shared/jobs/worker"

import { maintenance, registrations } from "./registrations"

const idleMs = 2 * 60 * 1000
const idleCheckMs = 30 * 1000
// Each backstop keeps Neon up ~8 minutes, so it stays rare.
const backstopMs = 6 * 60 * 60 * 1000
const retryMs = 60 * 1000

type Awake = {
  boss: PgBoss
  stopMaintenance: () => void
  idleCheck: ReturnType<typeof setInterval>
}

const activity: JobActivity = { running: 0, lastAt: Date.now() }
let awake: Awake | undefined
let alarm: ReturnType<typeof setTimeout> | undefined
let stopping = false
// Wake and sleep run one at a time, in the order they were asked for.
let steps = Promise.resolve()

function step(run: () => Promise<void>) {
  steps = steps.then(run).catch((error: unknown) => {
    console.error("[worker] step failed", error)
  })
  return steps
}

function wakeIn(ms: number, reason: string) {
  clearTimeout(alarm)
  alarm = setTimeout(() => void wake(reason), ms)
}

function wake(reason: string) {
  activity.lastAt = Date.now()
  return step(async () => {
    if (awake || stopping) return
    clearTimeout(alarm)
    const boss = createBoss({ max: 5, supervise: true })
    try {
      await boss.start()
      await startWorkers(registrations, { boss, activity })
    } catch (error) {
      await boss.stop({ graceful: false }).catch(() => {})
      wakeIn(retryMs, "retry after a failed start")
      throw error
    }
    awake = {
      boss,
      stopMaintenance: startMaintenance(maintenance),
      idleCheck: setInterval(() => void sleepIfIdle(), idleCheckMs),
    }
    console.info(`[worker] awake (${reason})`)
  })
}

async function sleep() {
  if (!awake) return
  const { boss, stopMaintenance, idleCheck } = awake
  awake = undefined
  clearInterval(idleCheck)
  stopMaintenance()
  // Graceful: running jobs get up to 30s to finish; the rest stay queued.
  await boss.stop({ graceful: true, timeout: 30_000 })
}

function sleepIfIdle() {
  return step(async () => {
    if (!awake || activity.running > 0) return
    if (Date.now() - activity.lastAt < idleMs) return
    // Asks the job table itself: getQueues' counts are a cache the monitor
    // refreshes now and then, and can read 0 with a job waiting. Queued
    // includes retries waiting out their backoff; active ones are ours.
    const { boss } = awake
    const waiting = await Promise.all(
      registrations.map((r) => boss.findJobs(r.job.name, { queued: true }))
    )
    if (waiting.some((jobs) => jobs.length > 0)) return
    await sleep()
    wakeIn(backstopMs, "periodic check")
    console.info("[worker] queue empty: sleeping until woken")
  })
}

async function main() {
  const server = createServer((request, response) => {
    if (request.method === "POST" && request.url === "/wake") {
      void wake("woken by the app")
      response.writeHead(204).end()
      return
    }
    response.writeHead(404).end()
  })
  // "::" takes IPv4 and IPv6: Railway's private network can be IPv6-only.
  server.listen(env.WORKER_PORT, "::")

  await wake("start")
  console.info(
    `[worker] running ${registrations.length} job type(s): ${
      registrations.map((r) => r.job.name).join(", ") || "none"
    }; wake on POST :${env.WORKER_PORT}/wake`
  )

  const stop = async (signal: string) => {
    if (stopping) return
    stopping = true
    console.info(`[worker] ${signal}: finishing running jobs, then stopping`)
    clearTimeout(alarm)
    server.close()
    await step(sleep)
    process.exit(0)
  }
  process.on("SIGINT", () => void stop("SIGINT"))
  process.on("SIGTERM", () => void stop("SIGTERM"))
}

main().catch((error: unknown) => {
  console.error("[worker] failed to start", error)
  process.exit(1)
})
