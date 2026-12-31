import { randomUUID } from "node:crypto"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { newsletterRetention } from "@/shared/config/limits"

// Needs a database; skipped when DATABASE_URL is unset.
const hasDatabase = Boolean(process.env.DATABASE_URL)

describe.runIf(hasDatabase)("newsletter list", () => {
  let db: typeof import("@/shared/db").db
  let service: typeof import("../service")
  let purgeExpiredData: typeof import("@/shared/retention").purgeExpiredData

  const tag = randomUUID()
  const address = (name: string) => `${name}-${tag}@example.com`

  beforeAll(async () => {
    ;({ db } = await import("@/shared/db"))
    service = await import("../service")
    ;({ purgeExpiredData } = await import("@/shared/retention"))
  })

  afterAll(async () => {
    await db.newsletterSubscriber.deleteMany({
      where: { email: { endsWith: `-${tag}@example.com` } },
    })
  })

  it("adds an address from the form only once its owner confirms", async () => {
    const email = address("form")
    const token = (await service.requestSubscription(email))!
    expect(await service.isSubscribed(email)).toBe(false)
    expect(await service.findByToken(token)).toEqual({
      email,
      state: "pending",
    })

    expect(await service.confirm(token)).toBe(true)
    expect(await service.isSubscribed(email)).toBe(true)
    // A second click changes nothing; asking again sends nothing.
    expect(await service.confirm(token)).toBe(true)
    expect(await service.requestSubscription(email)).toBeNull()
  })

  it("doesn't confirm an old link", async () => {
    const email = address("old")
    const token = (await service.requestSubscription(email))!
    await db.newsletterSubscriber.update({
      where: { email },
      data: {
        requestedAt: new Date(Date.now() - newsletterRetention.pendingMs - 1),
      },
    })
    expect(await service.confirm(token)).toBe(false)
    expect(await service.isSubscribed(email)).toBe(false)
  })

  it("a confirmation link never brings back someone who left", async () => {
    const email = address("left")
    const token = (await service.requestSubscription(email))!
    await service.confirm(token)
    await service.unsubscribe(email)
    expect(await service.isSubscribed(email)).toBe(false)
    expect(await service.confirm(token)).toBe(false)
    expect(await service.isSubscribed(email)).toBe(false)
  })

  it("a signed-in user is on at once, off at once, whatever the case", async () => {
    const email = address("user")
    await service.subscribe(email.toUpperCase(), "settings")
    expect(await service.isSubscribed(email)).toBe(true)
    const before = await db.newsletterSubscriber.findUniqueOrThrow({
      where: { email },
    })
    await service.unsubscribe(email.toUpperCase())
    expect(await service.isSubscribed(email)).toBe(false)

    // Back on, on the same row.
    await service.subscribe(email, "welcome")
    expect(
      await db.newsletterSubscriber.findUniqueOrThrow({ where: { email } })
    ).toMatchObject({ token: before.token, source: "welcome" })
  })

  it("forgets unconfirmed requests and people who left, when it's time", async () => {
    const [stale, gone, kept] = ["stale", "gone", "kept"].map(address)
    await service.requestSubscription(stale!)
    await service.subscribe(gone!, "settings")
    await service.unsubscribe(gone!)
    await service.subscribe(kept!, "settings")

    const left = async () =>
      (
        await db.newsletterSubscriber.findMany({
          where: { email: { in: [stale!, gone!, kept!] } },
          select: { email: true },
        })
      ).map((row) => row.email)
    // Older rows, not a later clock: that would also clear away what other
    // tests, running at the same time, have in the database.
    const ago = (ms: number) => new Date(Date.now() - ms - 60_000)

    await db.newsletterSubscriber.update({
      where: { email: stale! },
      data: { requestedAt: ago(newsletterRetention.pendingMs) },
    })
    await purgeExpiredData()
    expect((await left()).sort()).toEqual([gone, kept].sort())
    await db.newsletterSubscriber.update({
      where: { email: gone! },
      data: { unsubscribedAt: ago(newsletterRetention.leftMs) },
    })
    await purgeExpiredData()
    expect(await left()).toEqual([kept])
  })
})
