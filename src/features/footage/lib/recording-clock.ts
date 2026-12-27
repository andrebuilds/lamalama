/**
 * How far into a recording we are. Pauses don't count, as they don't in the
 * recorded files, so marks and cursor samples land where they were made.
 */
export function recordingClock(now: () => number = Date.now) {
  let startedAt: number | null = null
  let pausedAt: number | null = null
  let pausedMs = 0
  return {
    start() {
      startedAt = now()
      pausedAt = null
      pausedMs = 0
    },
    pause() {
      if (startedAt !== null) pausedAt ??= now()
    },
    resume() {
      if (pausedAt === null) return
      pausedMs += now() - pausedAt
      pausedAt = null
    },
    elapsed() {
      return startedAt === null ? 0 : (pausedAt ?? now()) - startedAt - pausedMs
    },
    /** Recording right now: neither waiting to start nor paused. */
    running() {
      return startedAt !== null && pausedAt === null
    },
    reset() {
      startedAt = null
      pausedAt = null
      pausedMs = 0
    },
  }
}
