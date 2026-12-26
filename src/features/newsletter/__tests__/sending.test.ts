import { randomUUID } from "node:crypto"

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { newsletterSending } from "@/shared/config/limits"

/** Resend, in memory: contacts, one kind of segment, broadcasts. */
const fake = vi.hoisted(() => {
  type Contact = { email: string; unsubscribed: boolean; segments: Set<string> }
  type Broadcast = {
    status: "draft" | "queued" | "sent"
    segmentId: string
    to: string[]
    events: Record<string, string[]>
  }
  const state = {
    contacts: new Map<string, Contact>(),
    segments: [] as { id: string; name: string }[],
    broadcasts: new Map<string, Broadcast>(),
    /** Fails every call to `method` with this error. */
    failing: null as null | { method: string; name: string; message: string },
  }
  let next = 0
  const answer = <T>(method: string, run: () => T) =>
    Promise.resolve(
      state.failing?.method === method
        ? {
            data: null,
            error: { ...state.failing, statusCode: 400 },
          }
        : { data: run(), error: null }
    )
  const missing = {
    data: null,
    error: { name: "not_found", message: "Not found", statusCode: 404 },
  }
  const list = <T>(data: T[]) => ({ object: "list", data, has_more: false })
  const get = (email: string) => state.contacts.get(email)!

  class Resend {
    segments = {
      list: () => answer("segments.list", () => list(state.segments)),
      create: ({ name }: { name: string }) =>
        answer("segments.create", () => {
          const segment = { id: `seg-${++next}`, name }
          state.segments.push(segment)
          return segment
        }),
    }
    contacts = {
      list: ({ segmentId }: { segmentId: string }) =>
        answer("contacts.list", () =>
          list(
            [...state.contacts.values()]
              .filter((contact) => contact.segments.has(segmentId))
              .map((contact) => ({ ...contact, id: contact.email }))
          )
        ),
      get: ({ email }: { email: string }) =>
        state.contacts.has(email)
          ? answer("contacts.get", () => ({ ...get(email), id: email }))
          : Promise.resolve(missing),
      create: (input: { email: string; segments: { id: string }[] }) =>
        answer("contacts.create", () => {
          state.contacts.set(input.email, {
            email: input.email,
            unsubscribed: false,
            segments: new Set(input.segments.map(({ id }) => id)),
          })
          return { id: input.email }
        }),
      update: (input: { email: string; unsubscribed: boolean }) =>
        answer("contacts.update", () => {
          get(input.email).unsubscribed = input.unsubscribed
          return { id: input.email }
        }),
      remove: ({ email }: { email: string }) =>
        state.contacts.has(email)
          ? answer("contacts.remove", () => state.contacts.delete(email))
          : Promise.resolve(missing),
      segments: {
        add: (input: { email: string; segmentId: string }) =>
          answer("contacts.segments.add", () =>
            get(input.email).segments.add(input.segmentId)
          ),
        remove: (input: { email: string; segmentId: string }) =>
          answer("contacts.segments.remove", () =>
            get(input.email).segments.delete(input.segmentId)
          ),
      },
    }
    broadcasts = {
      create: ({ segmentId }: { segmentId: string }) =>
        answer("broadcasts.create", () => {
          const id = `bc-${++next}`
          state.broadcasts.set(id, {
            status: "draft",
            segmentId,
            to: [],
            events: {},
          })
          return { id }
        }),
      get: (id: string) =>
        answer("broadcasts.get", () => ({
          id,
          status: state.broadcasts.get(id)!.status,
        })),
      send: (id: string) =>
        answer("broadcasts.send", () => {
          const broadcast = state.broadcasts.get(id)!
          if (broadcast.status !== "draft") throw new Error("sent twice")
          broadcast.status = "sent"
          broadcast.to = [...state.contacts.values()]
            .filter(
              (contact) =>
                contact.segments.has(broadcast.segmentId) &&
                !contact.unsubscribed
            )
            .map(({ email }) => email)
          broadcast.events.sent = [...broadcast.to]
          return { id }
        }),
      recipients: (id: string, { type }: { type: string }) =>
        answer("broadcasts.recipients", () =>
          list(
            (state.broadcasts.get(id)!.events[type] ?? []).map((email) => ({
              id: email,
              email,
            }))
          )
        ),
    }
  }
  return { state, Resend }
})

const enqueue = vi.hoisted(() => vi.fn().mockResolvedValue("job"))
const edition = vi.hoisted(() => ({
  version: "Test",
  // Each test sets its own.
  newsletter: "test",
  date: "2026-12-26",
  title: "Something new",
  description: "It does more.",
  icon: "rocket",
  changes: [{ type: "new", text: "More." }],
}))

vi.mock("resend", () => ({ Resend: fake.Resend }))
vi.mock("@/shared/jobs", () => ({ enqueue }))
vi.mock("@/features/changelog/server", () => ({ releases: [edition] }))
vi.mock("@/shared/email/worker", () => ({
  renderEmailInChild: () => Promise.resolve({ html: "<p>", text: "text" }),
}))

// Needs a database; skipped when DATABASE_URL is unset.
const hasDatabase = Boolean(process.env.DATABASE_URL)

describe.runIf(hasDatabase)("sending a newsletter", () => {
  let db: typeof import("@/shared/db").db
  let service: typeof import("../service")
  let sending: typeof import("../sending")
  let sendNewsletter: typeof import("../jobs/send-newsletter").sendNewsletter

  let tag = ""
  const address = (name: string) => `${name}-${tag}@example.com`
  const attempt = (isLastAttempt = false) => ({
    signal: new AbortController().signal,
    isLastAttempt,
  })
  /** Runs the job that was queued last. */
  const runJob = (isLastAttempt = false) =>
    sendNewsletter(enqueue.mock.lastCall![1], attempt(isLastAttempt))
  const newsletter = () =>
    db.newsletter.findUniqueOrThrow({ where: { id: tag } })
  const deliveries = async () =>
    Object.fromEntries(
      (
        await db.newsletterRecipient.findMany({
          where: {
            newsletterId: tag,
            subscriber: { email: { endsWith: `-${tag}@example.com` } },
          },
          include: { subscriber: true },
        })
      ).map(({ subscriber, delivery }) => [
        subscriber.email.split("-")[0],
        delivery,
      ])
    )
  const received = () =>
    [...fake.state.broadcasts.values()]
      .flatMap(({ to }) => to)
      // Other tests share the database.
      .filter((email) => email.endsWith(`-${tag}@example.com`))
      .map((email) => email.split("-")[0])
      .sort()
  /** As if the last send was an hour ago. */
  const anHourLater = () =>
    db.newsletterSend.updateMany({
      where: { newsletterId: tag },
      data: {
        acceptedAt: new Date(Date.now() - newsletterSending.settleMs * 2),
      },
    })

  beforeAll(async () => {
    ;({ db } = await import("@/shared/db"))
    service = await import("../service")
    sending = await import("../sending")
    ;({ sendNewsletter } = await import("../jobs/send-newsletter"))
  })

  beforeEach(async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    tag = randomUUID()
    edition.newsletter = tag
    fake.state.contacts.clear()
    fake.state.broadcasts.clear()
    fake.state.segments.length = 0
    fake.state.failing = null
    enqueue.mockClear()
    for (const name of ["ada", "bob"]) {
      await service.subscribe(address(name), "settings")
    }
    // Asked but never confirmed: gets nothing.
    await service.requestSubscription(address("eve"))
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await db.newsletter.deleteMany({ where: { id: tag } })
    await db.newsletterSubscriber.deleteMany({
      where: { email: { endsWith: `-${tag}@example.com` } },
    })
  })

  afterAll(async () => {
    await db.$disconnect()
  })

  it("goes once to everyone who confirmed", async () => {
    expect(await sending.startNewsletter(tag, true)).toBe(true)
    await runJob()
    expect(received()).toEqual(["ada", "bob"])
    expect(await newsletter()).toMatchObject({
      status: "SENT",
      automatic: true,
    })

    // A second start, and the same job again, do nothing.
    expect(await sending.startNewsletter(tag, true)).toBe(false)
    await runJob()
    expect(received()).toEqual(["ada", "bob"])
  })

  it("the worker sends a new entry by itself, never an old one", async () => {
    const day = new Date(edition.date).getTime()
    await sending.announceEditions(new Date(day + newsletterSending.freshMs))
    expect(enqueue).not.toHaveBeenCalled()

    vi.spyOn(console, "info").mockImplementation(() => {})
    await sending.announceEditions(new Date(day + 1000))
    await sending.announceEditions(new Date(day + 2000))
    expect(enqueue).toHaveBeenCalledTimes(1)
  })

  it("says which key it needs, and carries on once it has it", async () => {
    await sending.startNewsletter(tag, false)
    fake.state.failing = {
      method: "segments.list",
      name: "restricted_api_key",
      message: "This API key is restricted to only send emails",
    }
    await runJob()
    const failed = await newsletter()
    expect(failed.status).toBe("FAILED")
    expect(failed.errorMessage).toContain("full access")

    fake.state.failing = null
    await sending.retryNewsletter(tag)
    await runJob()
    expect(received()).toEqual(["ada", "bob"])
    expect((await newsletter()).status).toBe("SENT")
  })

  it("a failure between the draft and the send doesn't make a second draft", async () => {
    await sending.startNewsletter(tag, false)
    fake.state.failing = {
      method: "broadcasts.send",
      name: "internal_server_error",
      message: "Oops",
    }
    await expect(runJob()).rejects.toThrow("Oops")
    expect((await newsletter()).status).toBe("SENDING")
    await expect(runJob(true)).rejects.toThrow("Oops")
    expect((await newsletter()).status).toBe("FAILED")

    fake.state.failing = null
    await sending.retryNewsletter(tag)
    await runJob()
    expect(fake.state.broadcasts.size).toBe(1)
    expect(received()).toEqual(["ada", "bob"])
  })

  it("shows who got it, and tries again only for who didn't", async () => {
    await sending.startNewsletter(tag, false)
    await runJob()
    const [first] = fake.state.broadcasts.values()
    // Resend never sent Bob's.
    first!.to = first!.events.sent = first!.events.delivered = [address("ada")]
    await expect(sending.retryNewsletter(tag)).rejects.toThrow("half an hour")

    await anHourLater()
    // Joined later: not for them.
    await service.subscribe(address("cyd"), "settings")
    await sending.retryNewsletter(tag)
    expect(await deliveries()).toEqual({ ada: "DELIVERED", bob: "PENDING" })
    await runJob()
    expect(received()).toEqual(["ada", "bob"])

    await sending.refreshDeliveries(tag, { force: true })
    expect(await deliveries()).toEqual({ ada: "DELIVERED", bob: "SENT" })
    await anHourLater()
    await expect(sending.retryNewsletter(tag)).rejects.toThrow("already got it")
  })

  it("waits a few minutes before asking Resend who got it", async () => {
    await sending.startNewsletter(tag, false)
    await runJob()
    const [first] = fake.state.broadcasts.values()
    first!.events.delivered = [address("ada"), address("bob")]

    // Too soon: it doesn't ask, so Resend has no early answer to repeat.
    await sending.refreshDeliveries(tag)
    expect((await newsletter()).checkedAt).toBeNull()
    expect(await deliveries()).toEqual({ ada: "PENDING", bob: "PENDING" })

    await anHourLater()
    await sending.refreshDeliveries(tag)
    expect(await deliveries()).toEqual({ ada: "DELIVERED", bob: "DELIVERED" })
  })

  it("respects people who left through the link in a newsletter", async () => {
    await sending.startNewsletter(tag, false)
    await runJob()
    const [first] = fake.state.broadcasts.values()
    first!.events.unsubscribed = [address("ada")]
    fake.state.contacts.get(address("ada"))!.unsubscribed = true

    // Settings asks Resend, so the switch is off right away.
    expect(await service.isSubscribed(address("ada"))).toBe(false)
    expect(fake.state.contacts.has(address("ada"))).toBe(false)

    // Signing up again counts, even if Resend's old news says otherwise.
    await anHourLater()
    await service.subscribe(address("ada"), "settings")
    await sending.refreshDeliveries(tag, { force: true })
    expect(await service.isSubscribed(address("ada"))).toBe(true)
  })

  it("leaves out who left in Resend since the last newsletter", async () => {
    await sending.startNewsletter(tag, false)
    await runJob()
    fake.state.contacts.get(address("ada"))!.unsubscribed = true
    // The next newsletter.
    await db.newsletter.deleteMany({ where: { id: tag } })
    fake.state.broadcasts.clear()
    await sending.startNewsletter(tag, false)
    await runJob()
    expect(received()).toEqual(["bob"])
    expect(await deliveries()).toEqual({ ada: "SKIPPED", bob: "PENDING" })
    expect(await service.isSubscribed(address("ada"))).toBe(false)
  })

  it("removing someone deletes them from Resend and from the lists", async () => {
    await sending.startNewsletter(tag, false)
    await runJob()
    const bob = await db.newsletterSubscriber.findUniqueOrThrow({
      where: { email: address("bob") },
    })
    await service.removeSubscriber(bob.id)
    expect(fake.state.contacts.has(address("bob"))).toBe(false)
    expect(Object.keys(await deliveries())).toEqual(["ada"])
  })
})
