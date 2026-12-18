import "server-only"

import { createHash } from "node:crypto"

import { betterAuth } from "better-auth"
import { prismaAdapter } from "better-auth/adapters/prisma"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { nextCookies } from "better-auth/next-js"
import { admin } from "better-auth/plugins/admin"
import { adminAc, userAc } from "better-auth/plugins/admin/access"
import { magicLink } from "better-auth/plugins/magic-link"

import { getAppSettings } from "@/shared/app-settings"
import { env } from "@/shared/config/env"
import { site } from "@/shared/config/site"
import { db } from "@/shared/db"
import { sendEmail } from "@/shared/email"
import { AppError } from "@/shared/lib/errors"
import { consumeRateLimit } from "@/shared/rate-limit"

import { AdminSignInEmail } from "../emails/admin-sign-in-email"
import { MagicLinkEmail } from "../emails/magic-link-email"
import { WelcomeEmail } from "../emails/welcome-email"
import { hasAdminAccess } from "./admin"
import { FRESH_SESSION_SECONDS } from "./fresh-session"

/** Staff sessions end sooner than everyone else's (7 days). */
const ADMIN_SESSION_SECONDS = 12 * 60 * 60

// BETTER_AUTH_SECRET and BETTER_AUTH_URL are read from the environment
// (validated in env.ts); the skill says not to repeat them here.
export const auth = betterAuth({
  appName: site.name,
  database: prismaAdapter(db, { provider: "postgresql" }),

  socialProviders: {
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    },
    github: {
      clientId: env.GITHUB_CLIENT_ID,
      clientSecret: env.GITHUB_CLIENT_SECRET,
    },
  },

  user: {
    additionalFields: {
      // `role` and the ban fields come from the admin plugin below.
      // Picked llama mascot (shown in the user menu). Only set through
      // account/actions.ts; an unknown id simply renders no mascot.
      mascot: { type: "string", required: false, input: false },
    },
  },

  account: {
    // One person, one account: Google, GitHub and magic link all resolve to
    // the same user when the email matches and the provider says it's
    // verified. Only Google is trusted outright (its account emails are
    // always verified); a GitHub email links only when GitHub verified it,
    // or anyone could claim an account with an unverified address.
    accountLinking: { enabled: true, trustedProviders: ["google"] },
    // Google/GitHub access and refresh tokens are stored AES-256-GCM
    // encrypted (security skill). We don't call their APIs yet, but a
    // database leak must not hand out working provider tokens.
    encryptOAuthTokens: true,
  },

  session: {
    // Saves a database read per request; sessions are re-checked every 5 min.
    cookieCache: { enabled: true, maxAge: 60 * 5 },
    // Better Auth's own sensitive endpoints follow the same 15 minutes as
    // our account deletion.
    freshAge: FRESH_SESSION_SECONDS,
  },

  rateLimit: {
    // "memory" resets on every serverless cold start
    // (better-auth-security-best-practices).
    storage: "database",
  },

  // The profile form (updateProfile) is the only way to change the user:
  // the raw endpoint skips its validation and would accept any image URL.
  // auth.api.updateUser on the server still works.
  // The admin console only creates, deactivates and reactivates users
  // (features/admin): every other admin endpoint is off, so no admin can
  // impersonate, promote, set passwords or delete through the API.
  disabledPaths: [
    "/update-user",
    "/admin/impersonate-user",
    "/admin/stop-impersonating",
    "/admin/set-role",
    "/admin/set-user-password",
    "/admin/remove-user",
    "/admin/update-user",
  ],

  databaseHooks: {
    user: {
      create: {
        // With sign-ups closed (admin console, Security), only users an
        // admin adds and people with an open invitation get an account.
        // OAuth and magic links redirect to /sign-in?error=SIGNUPS_CLOSED.
        before: async (user, ctx) => {
          // GitHub can hand over an address its owner never verified.
          // Such an account would claim someone else's email (and send
          // them our welcome email), so it isn't created. Magic links and
          // Google always verify; only admins add users without it.
          if (!user.emailVerified && ctx?.path !== "/admin/create-user") {
            throw new APIError("FORBIDDEN", {
              code: "EMAIL_NOT_VERIFIED",
              message: "Verify your email address first.",
            })
          }
          const { signupsOpen } = await getAppSettings()
          if (signupsOpen || ctx?.path === "/admin/create-user") return
          const invited = await db.invitation.findFirst({
            where: {
              email: user.email.toLowerCase(),
              expiresAt: { gt: new Date() },
            },
            select: { id: true },
          })
          if (invited) return
          throw new APIError("FORBIDDEN", {
            code: "SIGNUPS_CLOSED",
            message: "Sign-ups are closed.",
          })
        },
        // Runs once per person: account linking reuses the existing user.
        // A failed send must not fail the sign-up, so it's only logged.
        after: async (user) => {
          try {
            await sendEmail({
              to: user.email,
              subject: `Welcome to ${site.name}`,
              react: <WelcomeEmail name={user.name} />,
            })
          } catch (error) {
            console.warn("Couldn't send the welcome email", error)
          }
        },
      },
    },
    // "Last active" for the admin console: set at sign-in and whenever
    // Better Auth refreshes the session (at most daily, while the app is
    // in use), so it costs no write per request.
    session: {
      create: {
        // Staff sessions last 12 hours: a forgotten admin tab is a bigger
        // risk than a forgotten user tab. Refreshes (after a day) never
        // reach an admin session, so 12 hours is the hard limit.
        before: async (session) => {
          if (!(await isAdminUser(session.userId))) return
          const limit = new Date(Date.now() + ADMIN_SESSION_SECONDS * 1000)
          if (session.expiresAt <= limit) return
          return { data: { ...session, expiresAt: limit } }
        },
        after: async (session) => markActive(session.userId),
      },
      update: { after: async (session) => markActive(session.userId) },
    },
  },

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/magic-link") return
      // The plugin's limit is per IP; this one stops anyone flooding a
      // single inbox from many addresses. Hashed: the counter row outlives
      // the window, and must not keep a plain email address.
      const email = String(ctx.body?.email ?? "").toLowerCase()
      try {
        await consumeRateLimit({
          key: `magic-link:${createHash("sha256").update(email).digest("hex")}`,
          limit: 5,
          windowSeconds: 60 * 60,
          message: "Too many sign-in links. Try again later.",
        })
      } catch (error) {
        if (error instanceof AppError) throw new APIError("TOO_MANY_REQUESTS")
        throw error
      }
    }),
  },

  plugins: [
    magicLink({
      expiresIn: 60 * 5,
      // A leaked database row can't be used to sign in.
      storeToken: "hashed",
      rateLimit: { window: 60, max: 3 },
      sendMagicLink: async ({ email, url }) => {
        // Admins sign in with Google or GitHub, which have two-step
        // verification: a stolen inbox alone must not open the staff
        // console. They get a note instead of a link. The page says "check
        // your inbox" either way, so nobody learns who is an admin.
        if (await isAdminEmail(email)) {
          await sendEmail({
            to: email,
            subject: `Sign in to ${site.name} with Google or GitHub`,
            react: <AdminSignInEmail />,
          })
          return
        }
        await sendEmail({
          to: email,
          subject: `Your ${site.name} sign-in link`,
          react: <MagicLinkEmail url={url} />,
        })
      },
    }),
    // Staff console. Admins are users with role ADMIN or listed in
    // ADMIN_USER_IDS; new users are always USER. Our roles are uppercase
    // (UserRole enum), so the plugin's permission sets are mapped to them.
    // A deactivated (banned) user can't start a session.
    admin({
      defaultRole: "USER",
      adminRoles: ["ADMIN"],
      adminUserIds: env.ADMIN_USER_IDS,
      roles: { ADMIN: adminAc, USER: userAc },
      bannedUserMessage:
        "This account has been deactivated. Contact support if you think this is a mistake.",
    }),
    // Must be last: lets Server Actions set auth cookies.
    nextCookies(),
  ],
})

async function isAdminUser(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true },
  })
  return user ? hasAdminAccess(user, env.ADMIN_USER_IDS) : false
}

async function isAdminEmail(email: string) {
  const user = await db.user.findUnique({
    where: { email: email.toLowerCase() },
    select: { id: true, role: true },
  })
  return user ? hasAdminAccess(user, env.ADMIN_USER_IDS) : false
}

async function markActive(userId: string | undefined) {
  if (!userId) return
  try {
    await db.user.update({
      where: { id: userId },
      data: { lastActiveAt: new Date() },
    })
  } catch (error) {
    // Only a statistic: never fail a sign-in over it.
    console.warn("Couldn't record last activity", error)
  }
}
