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

// Capture the welcome email instead of sending it; everything else is real.
const sendEmail = vi.fn()
vi.mock("@/shared/email", () => ({ sendEmail }))

// Needs a database; skipped when DATABASE_URL is unset. App modules are
// imported in beforeAll so a skipped suite never loads them (env
// validation would fail at collection time otherwise).
const hasDatabase = Boolean(process.env.DATABASE_URL)

describe.runIf(hasDatabase)("admin service", () => {
  let db: typeof import("@/shared/db").db
  let service: typeof import("../service")
  let getAppSettings: typeof import("@/shared/app-settings").getAppSettings

  const runId = randomUUID()
  const actor = { id: `test-admin-${runId}`, name: "Grace Hopper" }
  const createdIds: string[] = [actor.id]

  async function createUser(data: { role?: "USER" | "ADMIN" } = {}) {
    const id = `test-${randomUUID()}`
    createdIds.push(id)
    return db.user.create({
      data: { id, name: "Ada Lovelace", email: `${id}@example.com`, ...data },
    })
  }

  beforeAll(async () => {
    ;({ db } = await import("@/shared/db"))
    service = await import("../service")
    ;({ getAppSettings } = await import("@/shared/app-settings"))
    await db.user.create({
      data: {
        id: actor.id,
        name: actor.name,
        email: `${actor.id}@example.com`,
        role: "ADMIN",
      },
    })
  })

  beforeEach(() => sendEmail.mockClear())

  afterAll(async () => {
    await db.auditLog.deleteMany({ where: { actorId: actor.id } })
    await db.user.deleteMany({ where: { id: { in: createdIds } } })
  })

  function lastEntry() {
    return db.auditLog.findFirstOrThrow({
      where: { actorId: actor.id },
      orderBy: { createdAt: "desc" },
    })
  }

  describe("createUserAsAdmin", () => {
    it("creates a regular user with no password, welcomes and logs them", async () => {
      const email = `added-${runId}@example.com`

      const created = await service.createUserAsAdmin(actor, {
        name: "Katherine Johnson",
        email,
      })
      createdIds.push(created.id)

      const user = await db.user.findUniqueOrThrow({
        where: { id: created.id },
        include: { accounts: true },
      })
      expect(user.role).toBe("USER")
      expect(user.accounts).toHaveLength(0)
      expect(sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({ to: email, subject: "Welcome to LamaLama" })
      )
      expect(await lastEntry()).toMatchObject({
        action: "user.created",
        actorName: "Grace Hopper",
        targetId: created.id,
        message: `Grace Hopper added Katherine Johnson (${email}).`,
      })
    })

    it("refuses an email that already has an account", async () => {
      const existing = await createUser()

      await expect(
        service.createUserAsAdmin(actor, {
          name: "Someone",
          email: existing.email,
        })
      ).rejects.toMatchObject({
        code: "CONFLICT",
        fieldErrors: { email: ["That email already has an account."] },
      })
    })
  })

  describe("deactivateUser and reactivateUser", () => {
    it("bans the user and deletes their sessions, then lifts the ban", async () => {
      const user = await createUser()
      await db.session.create({
        data: {
          id: `test-session-${randomUUID()}`,
          token: randomUUID(),
          userId: user.id,
          expiresAt: new Date(Date.now() + 60_000),
        },
      })

      await service.deactivateUser(actor, user.id)

      const banned = await db.user.findUniqueOrThrow({
        where: { id: user.id },
        include: { sessions: true },
      })
      expect(banned.banned).toBe(true)
      expect(banned.sessions).toHaveLength(0)
      expect(await lastEntry()).toMatchObject({
        action: "user.deactivated",
        targetId: user.id,
      })

      await service.reactivateUser(actor, user.id)

      const restored = await db.user.findUniqueOrThrow({
        where: { id: user.id },
      })
      expect(restored.banned).toBe(false)
      expect(await lastEntry()).toMatchObject({
        action: "user.reactivated",
        targetId: user.id,
      })
    })

    it("refuses to deactivate an admin", async () => {
      const admin = await createUser({ role: "ADMIN" })

      await expect(
        service.deactivateUser(actor, admin.id)
      ).rejects.toMatchObject({ code: "FORBIDDEN" })
      const unchanged = await db.user.findUniqueOrThrow({
        where: { id: admin.id },
      })
      expect(unchanged.banned).toBe(false)
    })

    it("refuses to deactivate yourself", async () => {
      await expect(
        service.deactivateUser(actor, actor.id)
      ).rejects.toMatchObject({ code: "FORBIDDEN" })
    })

    it("says when the user is gone", async () => {
      await expect(
        service.deactivateUser(actor, `missing-${runId}`)
      ).rejects.toMatchObject({ code: "NOT_FOUND" })
    })
  })

  describe("setAppSetting", () => {
    // Maintenance only: closing sign-ups would race other suites that
    // create accounts at the same time.
    it("saves one switch and logs it", async () => {
      const before = await getAppSettings()

      await service.setAppSetting(actor, "maintenance", !before.maintenance)
      try {
        const after = await getAppSettings()
        expect(after.maintenance).toBe(!before.maintenance)
        expect(after.signupsOpen).toBe(before.signupsOpen)
        expect(await lastEntry()).toMatchObject({
          action: "setting.maintenance",
          actorId: actor.id,
        })
      } finally {
        await service.setAppSetting(actor, "maintenance", before.maintenance)
      }
    })
  })
})
