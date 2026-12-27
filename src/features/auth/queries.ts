import "server-only"

import { cookies, headers } from "next/headers"
import { redirect } from "next/navigation"
import { cache } from "react"

import { env } from "@/shared/config/env"

import { hasAdminAccess } from "./lib/admin"
import { auth } from "./lib/auth"
import { deviceName } from "./lib/device-name"
import { listDevices } from "./service"

/** The current session, or null. Cached for the duration of one request. */
export const getSession = cache(async () =>
  auth.api.getSession({ headers: await currentHeaders() })
)

/**
 * The request headers, with the cookies as they are now. After a Server
 * Action, Next re-renders the page with the cookies the action set, but
 * headers() still holds the original ones: without this, a refreshed
 * session cookie (new mascot, name or photo) is ignored until a reload.
 */
async function currentHeaders() {
  const requestHeaders = new Headers(await headers())
  requestHeaders.set("cookie", (await cookies()).toString())
  return requestHeaders
}

/**
 * The real access check for pages and actions. proxy.ts only does a fast
 * cookie-presence redirect; Next 16 docs say never to rely on it alone.
 */
export async function requireUser() {
  const session = await getSession()
  if (!session) redirect("/sign-in")
  return session
}

/** Whether this user may open the staff console (/admin). */
export function isAdmin(user: { id: string; role?: string | null }) {
  return hasAdminAccess(user, env.ADMIN_USER_IDS)
}

/**
 * The session read from the database, skipping the 5-minute cookie cache:
 * an admin who loses the role loses the console at once.
 */
const getFreshSession = cache(async () =>
  auth.api.getSession({
    headers: await currentHeaders(),
    query: { disableCookieCache: true },
  })
)

/**
 * The gate for every /admin page and admin action. Anyone else is sent to
 * the dashboard as if the console didn't exist (no 403 page).
 */
export async function requireAdmin() {
  const session = await getFreshSession()
  if (!session) redirect("/sign-in")
  if (!isAdmin(session.user)) redirect("/dashboard")
  return session
}

/**
 * The gate for admin route handlers: the session, or a 401 (signed out) or
 * 403 (not an admin) response to return as is.
 */
export async function requireApiAdmin() {
  const session = await getFreshSession()
  if (!session) {
    return { session: null, response: new Response(null, { status: 401 }) }
  }
  if (!isAdmin(session.user)) {
    return { session: null, response: new Response(null, { status: 403 }) }
  }
  return { session, response: null }
}

const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
})

/** Where the signed-in person is signed in, this device first. */
export async function getDevices() {
  const { user, session } = await requireUser()
  const devices = (await listDevices(user.id)).map((device) => {
    const name = deviceName(device.userAgent)
    return {
      id: device.id,
      name,
      isPhone: /iPhone|iPad|Android/.test(name),
      isCurrent: device.id === session.id,
      signedIn: day.format(device.createdAt),
      // Better Auth touches a session at most once a day while it's used.
      lastActive: day.format(device.updatedAt),
    }
  })
  return devices.sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent))
}
