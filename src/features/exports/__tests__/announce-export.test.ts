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

const sendWorkerEmail = vi.hoisted(() => vi.fn())
vi.mock("@/shared/email/worker", () => ({ sendWorkerEmail }))

// Needs a database; skipped when DATABASE_URL is unset.
describe.runIf(Boolean(process.env.DATABASE_URL))("announceExport", () => {
  const userId = `announce-${randomUUID()}`
  const email = `${userId}@example.com`
  let db: typeof import("@/shared/db").db
  let announceExport: typeof import("../jobs/announce-export").announceExport
  let workspaceId: string
  let projectId: string

  const makeExport = async (data: Record<string, unknown> = {}) =>
    (
      await db.export.create({
        data: {
          workspaceId,
          projectId,
          shape: "16:9",
          name: "Launch video",
          status: "READY",
          durationMs: 42_000,
          sizeBytes: 10_896_434,
          requestedById: userId,
          ...data,
        },
      })
    ).id

  beforeAll(async () => {
    ;({ db } = await import("@/shared/db"))
    ;({ announceExport } = await import("../jobs/announce-export"))
    await db.user.create({ data: { id: userId, name: "Ada", email } })
    ;({ id: workspaceId } = await db.workspace.create({
      data: {
        name: "Acme",
        memberships: { create: { userId, role: "EDITOR" } },
      },
    }))
    const kit = await db.brandKit.create({
      data: { workspaceId, name: "Acme", url: "https://acme.app/" },
    })
    ;({ id: projectId } = await db.project.create({
      data: { workspaceId, brandKitId: kit.id, name: "Launch video" },
    }))
  })

  beforeEach(async () => {
    sendWorkerEmail.mockReset().mockResolvedValue(undefined)
    await db.rateLimitBucket.deleteMany({
      where: { key: { startsWith: "export-emails" } },
    })
    await db.user.update({
      where: { id: userId },
      data: { exportEmails: true, banned: false },
    })
  })

  afterAll(async () => {
    await db.workspace.deleteMany({ where: { id: workspaceId } })
    await db.user.deleteMany({ where: { id: userId } })
    await db.rateLimitBucket.deleteMany({
      where: { key: { startsWith: "export-emails" } },
    })
    await db.$disconnect()
  })

  it("tells whoever started it that the export is ready", async () => {
    const id = await makeExport()
    await announceExport(id)
    expect(sendWorkerEmail).toHaveBeenCalledExactlyOnceWith({
      to: email,
      subject: "“Launch video” is ready to download",
      template: "export-ready",
      props: {
        name: "Launch video",
        details: "16:9 · 0:42 · 10.4 MB",
        url: expect.stringMatching(new RegExp(`/exports/${id}$`)),
      },
    })
  })

  it("says why an export failed", async () => {
    await announceExport(
      await makeExport({ status: "FAILED", errorMessage: "This clip is gone." })
    )
    expect(sendWorkerEmail).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        template: "export-failed",
        props: expect.objectContaining({ reason: "This clip is gone." }),
      })
    )
  })

  it("stays silent for people who shouldn't get one", async () => {
    // Still rendering, and an export nobody is behind any more.
    await announceExport(await makeExport({ status: "RENDERING" }))
    await announceExport(await makeExport({ requestedById: null }))

    const id = await makeExport()
    await db.user.update({
      where: { id: userId },
      data: { exportEmails: false },
    })
    await announceExport(id)
    await db.user.update({
      where: { id: userId },
      data: { exportEmails: true, banned: true },
    })
    await announceExport(id)
    await db.user.update({ where: { id: userId }, data: { banned: false } })
    const { id: membershipId } = await db.membership.delete({
      where: { userId_workspaceId: { userId, workspaceId } },
    })
    await announceExport(id)
    await db.membership.create({
      data: { id: membershipId, userId, workspaceId, role: "EDITOR" },
    })
    expect(sendWorkerEmail).not.toHaveBeenCalled()
  })

  it("stops at the daily limit, so sign-in links keep their share", async () => {
    const { userLimits } = await import("@/shared/config/limits")
    const id = await makeExport()
    for (let i = 0; i < userLimits.exportEmailsPerDay + 2; i++) {
      await announceExport(id)
    }
    expect(sendWorkerEmail).toHaveBeenCalledTimes(userLimits.exportEmailsPerDay)
  })

  it("never fails the export when the email can't be sent", async () => {
    sendWorkerEmail.mockRejectedValue(new Error("Resend is down"))
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    await expect(announceExport(await makeExport())).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})
