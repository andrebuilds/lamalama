import "server-only"

import { env } from "@/shared/config/env"

/** Options of the cookie that remembers the active workspace. */
export const activeWorkspaceCookie = {
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
  sameSite: "lax",
  httpOnly: true,
  // HTTPS only wherever the app runs on HTTPS, like the session cookie.
  secure: env.BETTER_AUTH_URL.startsWith("https://"),
} as const
