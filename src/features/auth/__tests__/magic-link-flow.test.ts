import { randomUUID } from "node:crypto"

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

// Capture the email instead of sending it; everything else is real.
const sendEmail = vi.fn()
vi.mock("@/shared/email", () => ({ sendEmail }))

// Needs a database; skipped when DATABASE_URL is unset. App modules are
// imported in beforeAll so a skipped suite never loads them (env
// validation would fail at collection time otherwise).
const hasDatabase = Boolean(process.env.DATABASE_URL)

describe.runIf(hasDatabase)("magic link sign-in", () => {
  let auth: typeof import("../lib/auth").auth
  let db: typeof import("@/shared/db").db

  beforeAll(async () => {
    ;({ auth } = await import("../lib/auth"))
    ;({ db } = await import("@/shared/db"))
  })

  const email = `magic-link-test-${randomUUID()}@example.com`

  beforeEach(() => sendEmail.mockClear())

  afterAll(async () => {
    await db.user.deleteMany({ where: { email } })
    await db.$disconnect()
  })

  async function requestLink() {
    await auth.api.signInMagicLink({
      body: { email, callbackURL: "/dashboard", errorCallbackURL: "/sign-in" },
      headers: new Headers(),
    })
    expect(sendEmail).toHaveBeenCalledTimes(1)
    const [{ to, react }] = sendEmail.mock.calls[0]
    expect(to).toBe(email)
    return new URL(react.props.url as string)
  }

  function verify(link: URL) {
    return auth.api.magicLinkVerify({
      query: Object.fromEntries(link.searchParams) as {
        token: string
        callbackURL?: string
        errorCallbackURL?: string
      },
      headers: new Headers(),
      asResponse: true,
    })
  }

  it("creates a verified user and a session, then redirects to the dashboard", async () => {
    const link = await requestLink()
    const response = await verify(link)

    expect(response.status).toBe(302)
    expect(new URL(response.headers.get("location")!, link).pathname).toBe(
      "/dashboard"
    )
    expect(response.headers.get("set-cookie")).toContain("session_token")

    const user = await db.user.findUniqueOrThrow({
      where: { email },
      include: { sessions: true },
    })
    expect(user.emailVerified).toBe(true)
    expect(user.role).toBe("USER")
    expect(user.sessions).toHaveLength(1)

    // The new account gets the welcome email, right after the link.
    expect(sendEmail).toHaveBeenCalledTimes(2)
    expect(sendEmail.mock.calls[1][0]).toMatchObject({
      to: email,
      subject: "Welcome to LamaLama",
    })
  })

  it("sends the welcome email only once", async () => {
    const link = await requestLink()
    await verify(link)
    expect(sendEmail).toHaveBeenCalledTimes(1)
  })

  it("stores the token hashed, never in plain text", async () => {
    const link = await requestLink()
    const token = link.searchParams.get("token")!

    const rows = await db.verification.findMany({
      where: { value: { contains: email } },
    })
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) expect(row.identifier).not.toBe(token)
  })

  it("rejects a link that was already used", async () => {
    const link = await requestLink()
    await verify(link)
    const second = await verify(link)

    const location = new URL(second.headers.get("location")!, link)
    expect(location.pathname).toBe("/sign-in")
    expect(location.searchParams.get("error")).toBe("INVALID_TOKEN")
  })

  it("stops sending links to one address after 5 in an hour", async () => {
    const flooded = `magic-link-flood-${randomUUID()}@example.com`
    const request = () =>
      auth.api.signInMagicLink({
        body: { email: flooded, callbackURL: "/dashboard" },
        headers: new Headers(),
      })
    for (let i = 0; i < 5; i++) await request()

    await expect(request()).rejects.toMatchObject({
      status: "TOO_MANY_REQUESTS",
    })
    expect(sendEmail).toHaveBeenCalledTimes(5)
  })

  it("refuses an account whose email the provider didn't verify", async () => {
    const context = await auth.$context
    const unverified = `unverified-${randomUUID()}@example.com`
    await expect(
      context.internalAdapter.createUser(
        { email: unverified, name: "Unverified", emailVerified: false },
        { method: "oauth" }
      )
    ).rejects.toMatchObject({ body: { code: "EMAIL_NOT_VERIFIED" } })
    expect(await db.user.count({ where: { email: unverified } })).toBe(0)
  })

  describe("staff accounts", () => {
    const adminEmail = `magic-link-admin-${randomUUID()}@example.com`
    let adminId: string

    beforeAll(async () => {
      ;({ id: adminId } = await db.user.create({
        data: {
          id: randomUUID(),
          name: "Staff",
          email: adminEmail,
          emailVerified: true,
          role: "ADMIN",
        },
      }))
    })

    afterAll(async () => {
      await db.user.deleteMany({ where: { email: adminEmail } })
    })

    it("sends an admin a note to use Google or GitHub, never a link", async () => {
      await auth.api.signInMagicLink({
        body: { email: adminEmail, callbackURL: "/dashboard" },
        headers: new Headers(),
      })
      expect(sendEmail).toHaveBeenCalledTimes(1)
      const [{ to, subject, react }] = sendEmail.mock.calls[0]
      expect(to).toBe(adminEmail)
      expect(subject).toContain("Google or GitHub")
      expect(react.props.url).toBeUndefined()
    })

    it("ends an admin session after 12 hours", async () => {
      const context = await auth.$context
      const session = await context.internalAdapter.createSession(
        adminId,
        false
      )
      const hours =
        (session.expiresAt.getTime() - Date.now()) / (60 * 60 * 1000)
      expect(hours).toBeGreaterThan(11.9)
      expect(hours).toBeLessThanOrEqual(12)
    })
  })
})
