import "server-only"

import { randomBytes } from "node:crypto"

import { newsletterRetention } from "@/shared/config/limits"
import { db, type Prisma } from "@/shared/db"

import { forgetContact, leftThroughLink } from "./lib/resend"

/** The rows that are on the list, for queries. */
export const onTheList = {
  confirmedAt: { not: null },
  unsubscribedAt: null,
} satisfies Prisma.NewsletterSubscriberWhereInput

export type SubscriberState = "subscribed" | "pending" | "expired" | "left"

type Row = {
  requestedAt: Date
  confirmedAt: Date | null
  unsubscribedAt: Date | null
}

export function stateOf(row: Row): SubscriberState {
  if (row.unsubscribedAt) return "left"
  if (row.confirmedAt) return "subscribed"
  return row.requestedAt.getTime() < Date.now() - newsletterRetention.pendingMs
    ? "expired"
    : "pending"
}

const newToken = () => randomBytes(32).toString("base64url")

export async function isSubscribed(email: string) {
  const row = await db.newsletterSubscriber.findUnique({
    where: { email: email.toLowerCase() },
  })
  if (!row || stateOf(row) !== "subscribed") return false
  // The link in a newsletter tells Resend, not us: ask, once they're there.
  const { syncedAt, confirmedAt } = row
  if (!syncedAt || confirmedAt! > syncedAt) return true
  const left = await leftThroughLink(row.email).catch(() => false)
  if (left) await unsubscribe(row.email)
  return !left
}

/**
 * Subscribes an address its owner already proved is theirs (they're signed
 * in with it), so there's nothing to confirm.
 */
export async function subscribe(email: string, source: "settings" | "welcome") {
  const now = new Date()
  const consent = {
    source,
    requestedAt: now,
    confirmedAt: now,
    unsubscribedAt: null,
  }
  await db.newsletterSubscriber.upsert({
    where: { email: email.toLowerCase() },
    create: { email: email.toLowerCase(), token: newToken(), ...consent },
    update: consent,
  })
}

/**
 * Records that someone typed this address in the public form. Returns the
 * token for the confirmation link, or null if it's already on the list
 * (nothing to confirm).
 */
export async function requestSubscription(email: string) {
  const row = await db.newsletterSubscriber.findUnique({ where: { email } })
  if (row && stateOf(row) === "subscribed") return null
  const request = {
    source: "changelog",
    requestedAt: new Date(),
    confirmedAt: null,
    unsubscribedAt: null,
  }
  const { token } = await db.newsletterSubscriber.upsert({
    where: { email },
    create: { email, token: newToken(), ...request },
    update: request,
    select: { token: true },
  })
  return token
}

/** Who a link in an email belongs to, or null if it's unknown. */
export async function findByToken(token: string) {
  const row = await db.newsletterSubscriber.findUnique({ where: { token } })
  return row && { email: row.email, state: stateOf(row) }
}

/** Puts a pending address on the list. False if it can't be any more. */
export async function confirm(token: string) {
  const { count } = await db.newsletterSubscriber.updateMany({
    where: {
      token,
      confirmedAt: null,
      unsubscribedAt: null,
      requestedAt: {
        gte: new Date(Date.now() - newsletterRetention.pendingMs),
      },
    },
    data: { confirmedAt: new Date() },
  })
  if (count > 0) return true
  return (await findByToken(token))?.state === "subscribed"
}

/** Takes someone off the list. Doing it twice is fine. */
export async function unsubscribe(email: string) {
  const { count } = await db.newsletterSubscriber.updateMany({
    where: { email: email.toLowerCase(), unsubscribedAt: null },
    data: { unsubscribedAt: new Date() },
  })
  if (count > 0) await forgetIfKnown(email)
}

/** Deletes someone's row (and what we sent them). Null if it's gone. */
export async function removeSubscriber(id: string) {
  const row = await db.newsletterSubscriber.findUnique({ where: { id } })
  if (!row) return null
  await forgetIfKnown(row.email)
  await db.newsletterSubscriber.deleteMany({ where: { id } })
  return row
}

/** Resend only has the people a newsletter was sent to. */
async function forgetIfKnown(email: string) {
  const row = await db.newsletterSubscriber.findUnique({
    where: { email: email.toLowerCase() },
    select: { email: true, syncedAt: true },
  })
  if (row?.syncedAt) await forgetContact(row.email)
}
