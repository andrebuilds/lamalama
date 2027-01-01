import { randomBytes, randomUUID } from "node:crypto"
import { existsSync } from "node:fs"

import { test as base, expect } from "@playwright/test"
import { serializeSignedCookie } from "better-call"
import pg from "pg"

/**
 * Signed-in tests need a real database: .env locally, a Postgres service
 * container in CI. They skip only when no database is configured.
 */
if (existsSync(".env")) process.loadEnvFile(".env")
export const hasDatabase = Boolean(process.env.DATABASE_URL_UNPOOLED)

/** Same as src/shared/db/connection-string.ts (no @/ alias in e2e). */
function strictSsl(connectionString: string) {
  const url = new URL(connectionString)
  if (
    ["prefer", "require", "verify-ca"].includes(
      url.searchParams.get("sslmode") ?? ""
    )
  ) {
    url.searchParams.set("sslmode", "verify-full")
  }
  return url.toString()
}

type TestUser = { id: string; name: string; email: string }

function connect() {
  return new pg.Client({
    connectionString: strictSsl(process.env.DATABASE_URL_UNPOOLED ?? ""),
  })
}

/**
 * Gives the user's workspace AI keys, as if they had been saved. They only
 * look right: nothing can be asked of a provider with them. The workspace
 * is created on the first visit, so open a page first.
 */
export async function giveAiKeys(user: TestUser, providers: string[]) {
  const db = connect()
  await db.connect()
  try {
    for (const [i, provider] of providers.entries()) {
      const { rowCount } = await db.query(
        `insert into workspace_secrets
           (id, "workspaceId", provider, encrypted, hint, "createdAt", "updatedAt")
         select $1, id, $2, 'x', $3, now() + $4 * interval '1 second', now()
         from workspaces where "personalOwnerId" = $5`,
        [randomUUID(), provider, `00${i + 1}${i + 1}`, i, user.id]
      )
      if (!rowCount) throw new Error("The user has no workspace yet")
    }
  } finally {
    await db.end()
  }
}

/**
 * Gives the user's clip a transcript, as if the worker had made it: no
 * transcription service is asked anything in these tests.
 */
export async function giveTranscript(
  user: TestUser,
  clipName: string,
  transcript: object
) {
  const db = connect()
  await db.connect()
  try {
    const { rowCount } = await db.query(
      `update footage set transcript = $1, "transcriptStatus" = 'READY'
       from workspaces w
       where w.id = footage."workspaceId" and w."personalOwnerId" = $2
         and footage.name = $3`,
      [JSON.stringify(transcript), user.id, clipName]
    )
    if (!rowCount) throw new Error("The user has no such clip")
  } finally {
    await db.end()
  }
}

export const test = base.extend<{
  /** A fresh user with a valid session cookie; deleted after the test. */
  signedInUser: TestUser
  /**
   * The signed-in user, made a staff admin (role ADMIN). Users it adds
   * must use an email ending in `-${adminUser.id}@example.com`; they and
   * its audit log entries are deleted after the test.
   */
  adminUser: TestUser
  /** The signed-in user is also signed in with Firefox on Linux. */
  secondDevice: void
  /** Console errors and warnings seen during the test. */
  consoleProblems: string[]
}>({
  signedInUser: async ({ context, baseURL }, use) => {
    const db = connect()
    await db.connect()
    const id = `e2e-${randomUUID()}`
    const user = { id, name: "Ada Lovelace", email: `${id}@example.com` }
    const token = randomBytes(24).toString("base64url")

    await db.query(
      `insert into users (id, name, email, "emailVerified", "updatedAt")
       values ($1, $2, $3, true, now())`,
      [user.id, user.name, user.email]
    )
    await db.query(
      `insert into sessions (id, token, "expiresAt", "userId", "updatedAt")
       values ($1, $2, now() + interval '1 hour', $3, now())`,
      [randomUUID(), token, user.id]
    )
    // Signed exactly the way Better Auth signs its session cookie.
    const cookie = await serializeSignedCookie(
      "better-auth.session_token",
      token,
      process.env.BETTER_AUTH_SECRET!
    )
    const value = cookie.split(";")[0].split("=").slice(1).join("=")
    await context.addCookies([
      { name: "better-auth.session_token", value, url: baseURL! },
      // Skips the one-time BYOK /welcome screen (the cookie holds the user id).
      { name: "byok_welcome_seen", value: user.id, url: baseURL! },
    ])

    await use(user)

    // Cascades to sessions, memberships and the personal workspace.
    await db.query("delete from users where id = $1", [user.id])
    await db.end()
  },

  adminUser: async ({ signedInUser }, use) => {
    const db = connect()
    await db.connect()
    // Before any page loads, so no cached session cookie has the old role.
    await db.query(`update users set role = 'ADMIN' where id = $1`, [
      signedInUser.id,
    ])

    await use(signedInUser)

    await db.query("delete from users where email like $1", [
      `%-${signedInUser.id}@example.com`,
    ])
    // No foreign key on audit logs: they outlive their users on purpose.
    await db.query(`delete from audit_logs where "actorId" = $1`, [
      signedInUser.id,
    ])
    await db.end()
  },

  secondDevice: async ({ signedInUser }, use) => {
    const db = connect()
    await db.connect()
    // Deleted with the user.
    await db.query(
      `insert into sessions (id, token, "expiresAt", "userId", "updatedAt", "userAgent")
       values ($1, $2, now() + interval '1 hour', $3, now(), $4)`,
      [
        randomUUID(),
        randomBytes(24).toString("base64url"),
        signedInUser.id,
        "Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0",
      ]
    )
    await db.end()
    await use()
  },

  consoleProblems: async ({ page }, use) => {
    const problems: string[] = []
    page.on("console", (message) => {
      if (message.type() === "error" || message.type() === "warning") {
        problems.push(`${message.type()}: ${message.text()}`)
      }
    })
    page.on("pageerror", (error) =>
      problems.push(`pageerror: ${error.message}`)
    )
    await use(problems)
  },
})

export { expect }
