import { randomUUID } from "node:crypto"

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

const sendEmail = vi.fn()
vi.mock("@/shared/email", () => ({ sendEmail }))

// Sign-ups closed for this file only: the real switch is one global row,
// and flipping it would break suites that create accounts in parallel.
vi.mock("@/shared/app-settings", () => ({
  getAppSettings: async () => ({ signupsOpen: false, maintenance: false }),
}))

// Needs a database; skipped when DATABASE_URL is unset. App modules are
// imported in beforeAll so a skipped suite never loads them (env
// validation would fail at collection time otherwise).
const hasDatabase = Boolean(process.env.DATABASE_URL)

describe.runIf(hasDatabase)("sign-ups closed", () => {
  let auth: typeof import("../lib/auth").auth
  let db: typeof import("@/shared/db").db

  const runId = randomUUID()
  const emailFor = (label: string) =>
    `signup-gate-${label}-${runId}@example.com`
  const inviterId = `test-inviter-${runId}`
  let workspaceId: string

  beforeAll(async () => {
    ;({ auth } = await import("../lib/auth"))
    ;({ db } = await import("@/shared/db"))
    await db.user.create({
      data: { id: inviterId, name: "Inviter", email: emailFor("inviter") },
    })
    ;({ id: workspaceId } = await db.workspace.create({
      data: { name: "Signup gate test" },
    }))
  })

  afterAll(async () => {
    await db.workspace.deleteMany({ where: { id: workspaceId } })
    await db.user.deleteMany({
      where: {
        email: { startsWith: "signup-gate-", endsWith: `${runId}@example.com` },
      },
    })
    await db.$disconnect()
  })

  /** Requests a magic link for `email` and follows it, like the inbox would. */
  async function signInWithMagicLink(email: string) {
    sendEmail.mockClear()
    await auth.api.signInMagicLink({
      body: { email, callbackURL: "/dashboard", errorCallbackURL: "/sign-in" },
      headers: new Headers(),
    })
    const link = new URL(sendEmail.mock.calls[0][0].react.props.url as string)
    const response = await auth.api.magicLinkVerify({
      query: Object.fromEntries(link.searchParams) as {
        token: string
        callbackURL?: string
        errorCallbackURL?: string
      },
      headers: new Headers(),
      asResponse: true,
    })
    return new URL(response.headers.get("location")!, link)
  }

  it("turns away a new email with a clear error", async () => {
    const email = emailFor("stranger")

    const location = await signInWithMagicLink(email)

    expect(location.pathname).toBe("/sign-in")
    expect(location.searchParams.get("error")).toBe("SIGNUPS_CLOSED")
    expect(await db.user.findUnique({ where: { email } })).toBeNull()
  })

  it("lets in someone with an open invitation", async () => {
    const email = emailFor("invited")
    await db.invitation.create({
      data: {
        workspaceId,
        email,
        role: "EDITOR",
        token: randomUUID(),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        invitedById: inviterId,
      },
    })

    const location = await signInWithMagicLink(email)

    expect(location.pathname).toBe("/dashboard")
    expect(await db.user.findUnique({ where: { email } })).not.toBeNull()
  })

  it("still turns away an expired invitation", async () => {
    const email = emailFor("expired")
    await db.invitation.create({
      data: {
        workspaceId,
        email,
        role: "EDITOR",
        token: randomUUID(),
        expiresAt: new Date(Date.now() - 1000),
        invitedById: inviterId,
      },
    })

    const location = await signInWithMagicLink(email)

    expect(location.searchParams.get("error")).toBe("SIGNUPS_CLOSED")
  })

  it("lets an admin add a user (Add user tab)", async () => {
    const email = emailFor("added")

    const { user } = await auth.api.createUser({
      body: { name: "Added by admin", email },
    })

    expect(user.email).toBe(email)
    expect(await db.user.findUnique({ where: { email } })).not.toBeNull()
  })
})
