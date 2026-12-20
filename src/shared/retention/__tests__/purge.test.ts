import { randomUUID } from "node:crypto"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

// Needs a database; skipped when DATABASE_URL is unset.
const hasDatabase = Boolean(process.env.DATABASE_URL)

describe.runIf(hasDatabase)("purgeExpiredData", () => {
  let db: typeof import("@/shared/db").db
  let purgeExpiredData: typeof import("..").purgeExpiredData

  const tag = randomUUID()
  const userId = `retention-${tag}`
  const day = 24 * 60 * 60 * 1000
  const now = new Date()

  beforeAll(async () => {
    ;({ db } = await import("@/shared/db"))
    ;({ purgeExpiredData } = await import(".."))
    await db.user.create({
      data: {
        id: userId,
        name: "Retention",
        email: `${userId}@example.com`,
        emailVerified: true,
      },
    })
    await db.rateLimitBucket.createMany({
      data: [
        { key: `old:${tag}`, count: 1, windowStart: new Date(+now - 3 * day) },
        { key: `new:${tag}`, count: 1, windowStart: new Date(+now - 1 * day) },
      ],
    })
    await db.rateLimit.createMany({
      data: [
        {
          id: `old-${tag}`,
          key: `old-ip:${tag}`,
          count: 1,
          lastRequest: BigInt(+now - 3 * day),
        },
        {
          id: `new-${tag}`,
          key: `new-ip:${tag}`,
          count: 1,
          lastRequest: BigInt(+now - 60_000),
        },
      ],
    })
    await db.session.createMany({
      data: [
        {
          id: `expired-${tag}`,
          token: `expired-${tag}`,
          userId,
          expiresAt: new Date(+now - 60_000),
          updatedAt: now,
        },
        {
          id: `active-${tag}`,
          token: `active-${tag}`,
          userId,
          expiresAt: new Date(+now + day),
          updatedAt: now,
        },
      ],
    })
    await db.verification.createMany({
      data: [
        {
          id: `expired-${tag}`,
          identifier: `expired-${tag}`,
          value: "x",
          expiresAt: new Date(+now - 60_000),
        },
        {
          id: `active-${tag}`,
          identifier: `active-${tag}`,
          value: "x",
          expiresAt: new Date(+now + 60_000),
        },
      ],
    })
  })

  afterAll(async () => {
    await db.rateLimitBucket.deleteMany({ where: { key: { endsWith: tag } } })
    await db.rateLimit.deleteMany({ where: { key: { endsWith: tag } } })
    await db.verification.deleteMany({
      where: { identifier: { endsWith: tag } },
    })
    await db.user.deleteMany({ where: { id: userId } })
    await db.$disconnect()
  })

  it("drops what has expired and keeps the rest", async () => {
    await purgeExpiredData(now)

    const keys = async <T extends { key: string }>(rows: Promise<T[]>) =>
      (await rows).map((row) => row.key).sort()
    expect(
      await keys(
        db.rateLimitBucket.findMany({ where: { key: { endsWith: tag } } })
      )
    ).toEqual([`new:${tag}`])
    expect(
      await keys(db.rateLimit.findMany({ where: { key: { endsWith: tag } } }))
    ).toEqual([`new-ip:${tag}`])
    expect(
      (await db.session.findMany({ where: { userId } })).map((s) => s.id)
    ).toEqual([`active-${tag}`])
    expect(
      (
        await db.verification.findMany({
          where: { identifier: { endsWith: tag } },
        })
      ).map((v) => v.id)
    ).toEqual([`active-${tag}`])
  })
})
