import "server-only"

import { adminLimits, newsletterSending } from "@/shared/config/limits"
import { db, type NewsletterDelivery, type Prisma } from "@/shared/db"

import { editions, findEdition } from "./lib/editions"
import { tokenSchema } from "./schema"
import * as service from "./service"

export { isSubscribed } from "./service"

/** For the page behind the confirmation link; null if it's unknown. */
export async function getSubscriberByToken(token: string) {
  const parsed = tokenSchema.safeParse(token)
  return parsed.success ? service.findByToken(parsed.data) : null
}

// ─── The staff console ──────────────────────────────────────────────────────
// Callers check requireAdmin() first.

/** People on the list now. */
export const countReaders = () =>
  db.newsletterSubscriber.count({ where: service.onTheList })

/**
 * Whether Resend had the time to say who it sent it to. Until then, no news
 * about someone means it's on its way, not that it was missed.
 */
const settled = (row: { status: string; sentAt: Date | null } | null) =>
  row?.status !== "SENT" ||
  row.sentAt!.getTime() < Date.now() - newsletterSending.settleMs

export type DeliveryCounts = Record<NewsletterDelivery, number>

function countDeliveries(
  groups: { delivery: NewsletterDelivery; count: number }[]
): DeliveryCounts {
  const counts: DeliveryCounts = {
    PENDING: 0,
    SENT: 0,
    DELIVERED: 0,
    BOUNCED: 0,
    SUPPRESSED: 0,
    COMPLAINED: 0,
    SKIPPED: 0,
  }
  for (const { delivery, count } of groups) counts[delivery] = count
  return counts
}

/** Every changelog entry that is a newsletter, newest first, sent or not. */
export async function listNewsletters() {
  const [rows, groups] = await Promise.all([
    db.newsletter.findMany({ orderBy: { createdAt: "desc" } }),
    db.newsletterRecipient.groupBy({
      by: ["newsletterId", "delivery"],
      _count: { _all: true },
    }),
  ])
  const list = (id: string) => {
    const row = rows.find((row) => row.id === id) ?? null
    const counts = countDeliveries(
      groups
        .filter((group) => group.newsletterId === id)
        .map((group) => ({
          delivery: group.delivery,
          count: group._count._all,
        }))
    )
    if (!settled(row)) {
      counts.SENT += counts.PENDING
      counts.PENDING = 0
    }
    return { id, row, counts }
  }
  return [
    ...editions.map((edition) => ({
      title: edition.title,
      ...list(edition.newsletter),
    })),
    // Sent, but its entry has since gone from the changelog.
    ...rows
      .filter((row) => !findEdition(row.id))
      .map((row) => ({ title: row.subject, ...list(row.id) })),
  ]
}

export type NewsletterSummary = Awaited<
  ReturnType<typeof listNewsletters>
>[number]

/** One newsletter and everyone it was for. Null if there's no such thing. */
export async function getNewsletter(id: string) {
  const edition = findEdition(id) ?? null
  const row = await db.newsletter.findUnique({
    where: { id },
    include: {
      recipients: {
        orderBy: { subscriber: { email: "asc" } },
        select: { delivery: true, subscriber: { select: { email: true } } },
      },
    },
  })
  if (!edition && !row) return null
  return {
    title: edition?.title ?? row!.subject,
    edition,
    row,
    /** Still being sent, or its news still coming in. */
    moving:
      row !== null &&
      row.status !== "FAILED" &&
      !(row.status === "SENT" && settled(row)),
    recipients: (row?.recipients ?? []).map(({ delivery, subscriber }) => ({
      email: subscriber.email,
      delivery:
        delivery === "PENDING" && !settled(row) ? ("SENT" as const) : delivery,
    })),
  }
}

/** Everyone who ever asked and wasn't deleted yet, newest first. */
export async function listSubscribers({
  q,
  page,
}: {
  q: string
  page: number
}) {
  const perPage = adminLimits.subscribersPerPage
  const where: Prisma.NewsletterSubscriberWhereInput = q
    ? { email: { contains: q, mode: "insensitive" } }
    : {}
  const [total, rows] = await Promise.all([
    db.newsletterSubscriber.count({ where }),
    db.newsletterSubscriber.findMany({
      where,
      orderBy: [{ requestedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ])
  return {
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / perPage)),
    subscribers: rows.map((row) => ({
      id: row.id,
      email: row.email,
      source: row.source,
      requestedAt: row.requestedAt,
      state: service.stateOf(row),
    })),
  }
}

export type SubscriberRow = Awaited<
  ReturnType<typeof listSubscribers>
>["subscribers"][number]
