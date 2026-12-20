/** Sensitive actions need a sign-in this recent (security checklist). */
export const FRESH_SESSION_SECONDS = 15 * 60

/**
 * Whether the session started recently enough for a sensitive action
 * (deleting the account). Pure, so tests can pass their own clock.
 */
export function isFreshSession(
  session: { createdAt: Date | string },
  now: Date = new Date()
): boolean {
  const started = new Date(session.createdAt).getTime()
  return now.getTime() - started <= FRESH_SESSION_SECONDS * 1000
}
