import "server-only"

import { Resend, type BroadcastRecipientEventType } from "resend"

import { env } from "@/shared/config/env"

/** Everyone who gets a newsletter is in this one (free plans have three). */
const segmentName = "LamaLama newsletter"

/** `message` is for the admin. `permanent`: trying again won't help. */
export class ResendError extends Error {
  constructor(
    message: string,
    readonly permanent: boolean,
    options?: { cause?: unknown }
  ) {
    super(message, options)
    this.name = "ResendError"
  }
}

let client: Resend | undefined
const resend = () => (client ??= new Resend(env.RESEND_API_KEY))

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// The whole account shares 10 requests a second with the sign-in links:
// this keeps well under it.
const paceMs = 200

type Answer<T> =
  | { data: T; error: null }
  | {
      data: null
      error: { name: string; message: string; statusCode: number | null }
    }

/** One request, slowly, trying again when Resend says it's too fast. */
async function call<T>(run: () => Promise<Answer<T>>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    await wait(paceMs)
    const { data, error } = await run()
    if (!error) return data
    if (error.name === "rate_limit_exceeded" && attempt < 5) {
      await wait(attempt * 1000)
      continue
    }
    if (error.name === "restricted_api_key") {
      throw new ResendError(
        "The Resend API key can only send single emails. The newsletter needs a key with full access.",
        true,
        { cause: error }
      )
    }
    throw new ResendError(
      `Resend said: ${error.message}`,
      error.name === "validation_error" || error.name === "invalid_api_key",
      { cause: error }
    )
  }
}

/** The same, but null when Resend doesn't have it. */
async function find<T>(run: () => Promise<Answer<T>>) {
  let missing = false
  const answer = await call<T | null>(async () => {
    const result = await run()
    missing = result.error?.name === "not_found"
    return missing ? { data: null, error: null } : result
  })
  return missing ? null : answer
}

/** Every page of a list. */
async function all<T extends { id: string }>(
  page: (options: {
    limit: number
    after?: string
  }) => Promise<Answer<{ data: T[]; has_more: boolean }>>
) {
  const rows: T[] = []
  for (;;) {
    const after = rows.at(-1)?.id
    const { data, has_more } = await call(() =>
      page({ limit: 100, ...(after && { after }) })
    )
    rows.push(...data)
    if (!has_more || data.length === 0) return rows
  }
}

async function segment() {
  const segments = await all((options) => resend().segments.list(options))
  const existing = segments.find(({ name }) => name === segmentName)
  if (existing) return existing.id
  const created = await call(() =>
    resend().segments.create({ name: segmentName })
  )
  return created.id
}

export type Reader = {
  email: string
  confirmedAt: Date
  syncedAt: Date | null
}

/**
 * Makes the segment hold exactly `readers`, and says who of them left
 * through the link in a newsletter (Resend knows before we do): those stay
 * out. `subscribed` tells whether an address is still on our list, just not
 * a reader this time; the rest are deleted from Resend.
 */
export async function syncAudience(
  readers: Reader[],
  subscribed: (email: string) => boolean
) {
  const segmentId = await segment()
  const members = new Map(
    (
      await all((options) => resend().contacts.list({ ...options, segmentId }))
    ).map((contact) => [contact.email.toLowerCase(), contact])
  )
  const left: string[] = []

  for (const { email, confirmedAt, syncedAt } of readers) {
    const member = members.get(email)
    members.delete(email)
    const contact =
      member ?? (await find(() => resend().contacts.get({ email })))
    if (!contact) {
      await call(() =>
        resend().contacts.create({
          email,
          unsubscribed: false,
          segments: [{ id: segmentId }],
        })
      )
      continue
    }
    if (contact.unsubscribed) {
      if (syncedAt && confirmedAt <= syncedAt) {
        left.push(email)
        continue
      }
      // They signed up again since.
      await call(() => resend().contacts.update({ email, unsubscribed: false }))
    }
    if (!member) {
      await call(() => resend().contacts.segments.add({ email, segmentId }))
    }
  }

  for (const email of members.keys()) {
    await (subscribed(email)
      ? call(() => resend().contacts.segments.remove({ email, segmentId }))
      : call(() => resend().contacts.remove({ email })))
  }
  return { segmentId, left }
}

/** A draft: nothing leaves until sendDraft. */
export async function createDraft(input: {
  segmentId: string
  name: string
  subject: string
  html: string
  text: string
}) {
  const { id } = await call(() =>
    resend().broadcasts.create({ ...input, from: env.EMAIL_FROM })
  )
  return id
}

export async function broadcastStatus(broadcastId: string) {
  return (await call(() => resend().broadcasts.get(broadcastId))).status
}

/** Sends a draft. Resend refuses anything that isn't a draft any more. */
export async function sendDraft(broadcastId: string) {
  await call(() => resend().broadcasts.send(broadcastId))
}

/** The addresses a broadcast has this news about (up to 15 minutes old). */
export async function recipientsWith(
  broadcastId: string,
  type: BroadcastRecipientEventType
) {
  const rows = await all((options) =>
    resend().broadcasts.recipients(broadcastId, { type, ...options })
  )
  return rows.map(({ email }) => email.toLowerCase())
}

/** Whether they left through a newsletter's link. Quick, for a page. */
export async function leftThroughLink(email: string) {
  const { data } = await Promise.race([
    resend().contacts.get({ email }),
    wait(2000).then(() => ({ data: null })),
  ])
  return data?.unsubscribed ?? false
}

/**
 * Deletes someone from Resend. Best effort: the next newsletter deletes
 * whoever isn't on our list anyway.
 */
export async function forgetContact(email: string) {
  await find(() => resend().contacts.remove({ email })).catch(
    (error: unknown) =>
      console.warn("[newsletter] couldn't delete a contact", error)
  )
}
