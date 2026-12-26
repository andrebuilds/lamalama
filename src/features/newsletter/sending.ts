import "server-only"

import { newsletterSending } from "@/shared/config/limits"
import { db, Prisma } from "@/shared/db"
import { enqueue } from "@/shared/jobs"
import { AppError } from "@/shared/lib/errors"

import { sendNewsletterJob } from "./jobs/definitions"
import { editions, findEdition } from "./lib/editions"
import {
  broadcastStatus,
  forgetContact,
  recipientsWith,
  ResendError,
} from "./lib/resend"
import { onTheList } from "./service"

const startSend = (sendId: string) =>
  enqueue(sendNewsletterJob, { sendId }, { singletonKey: sendId })

/**
 * Sends a newsletter for the first time, to everyone on the list now. The
 * newsletter's row is its lock: two starts at once, or a second one later,
 * find it taken and do nothing. Returns whether it started.
 */
export async function startNewsletter(id: string, automatic: boolean) {
  const edition = findEdition(id)
  if (!edition) throw new AppError("NOT_FOUND", "That newsletter is gone.")
  const readers = await db.newsletterSubscriber.findMany({
    where: onTheList,
    select: { id: true },
  })
  if (readers.length === 0) {
    throw new AppError("CONFLICT", "Nobody is on the list yet.")
  }

  let sendId: string
  try {
    sendId = await db.$transaction(async (tx) => {
      await tx.newsletter.create({
        data: { id, subject: edition.title, automatic },
      })
      const send = await tx.newsletterSend.create({
        data: { newsletterId: id },
      })
      await tx.newsletterRecipient.createMany({
        data: readers.map((reader) => ({
          newsletterId: id,
          subscriberId: reader.id,
          sendId: send.id,
        })),
      })
      return send.id
    })
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return false
    }
    throw error
  }
  await startSend(sendId)
  return true
}

/**
 * Tries again: carries on with a send that failed halfway, or starts a new
 * one for whoever Resend never sent it to. Never for someone who got it,
 * nor while the last one may still be going out.
 */
export async function retryNewsletter(id: string) {
  const newsletter = await db.newsletter.findUnique({
    where: { id },
    include: { sends: { orderBy: { createdAt: "asc" } } },
  })
  if (!newsletter) throw new AppError("NOT_FOUND", "That newsletter is gone.")
  const open = newsletter.sends.find((send) => !send.acceptedAt)
  if (open) {
    const stuckBefore = new Date(Date.now() - newsletterSending.stuckMs)
    if (newsletter.status !== "FAILED" && newsletter.updatedAt > stuckBefore) {
      throw new AppError("CONFLICT", "It’s being sent right now.")
    }
    await db.newsletter.update({
      where: { id },
      data: { status: "QUEUED", errorMessage: null },
    })
    await startSend(open.id)
    return
  }

  const settledBefore = new Date(Date.now() - newsletterSending.settleMs)
  if (newsletter.sends.some((send) => send.acceptedAt! > settledBefore)) {
    throw new AppError(
      "CONFLICT",
      "Resend may still be sending it. Try again half an hour after the last send."
    )
  }
  // Ask first: who got it since we last looked must not get it again.
  await refreshDeliveries(id, { force: true })
  for (const { broadcastId } of newsletter.sends) {
    if (broadcastId && (await broadcastStatus(broadcastId)) !== "sent") {
      throw new AppError("CONFLICT", "Resend is still sending it.")
    }
  }

  const sendId = await db.$transaction(async (tx) => {
    // Only one of two clicks finds it SENT.
    const { count } = await tx.newsletter.updateMany({
      where: { id, status: "SENT" },
      data: { status: "QUEUED", errorMessage: null },
    })
    if (count === 0) return null
    const send = await tx.newsletterSend.create({ data: { newsletterId: id } })
    const missed = await tx.newsletterRecipient.updateMany({
      where: {
        newsletterId: id,
        delivery: "PENDING",
        subscriber: onTheList,
      },
      data: { sendId: send.id },
    })
    if (missed.count === 0) {
      throw new AppError("CONFLICT", "Everyone on the list already got it.")
    }
    return send.id
  })
  if (sendId) await startSend(sendId)
}

/**
 * Asks Resend who got a newsletter, and saves it. Called when an admin
 * opens its page: no timer, so nothing keeps the database awake.
 */
export async function refreshDeliveries(
  id: string,
  { force = false }: { force?: boolean } = {}
) {
  const newsletter = await db.newsletter.findUnique({
    where: { id },
    include: {
      sends: { where: { acceptedAt: { not: null } } },
      recipients: {
        select: { subscriber: { select: { id: true, email: true } } },
      },
    },
  })
  // Nothing handed over yet: nothing to ask, and the clock doesn't start.
  if (!newsletter || newsletter.sends.length === 0) return
  const now = Date.now()
  const ago = (ms: number) => new Date(now - ms)
  if (!force) {
    const { checkedAt, sentAt } = newsletter
    if (checkedAt && checkedAt > ago(newsletterSending.refreshMs)) return
    if (sentAt && checkedAt && sentAt < ago(newsletterSending.watchMs)) return
    const tooSoon = ago(newsletterSending.quietMs)
    if (newsletter.sends.some((send) => send.acceptedAt! > tooSoon)) return
  }

  const idByEmail = new Map(
    newsletter.recipients.map(({ subscriber }) => [
      subscriber.email,
      subscriber.id,
    ])
  )
  for (const { id: sendId, broadcastId, acceptedAt } of newsletter.sends) {
    if (!broadcastId) continue
    // The later news wins.
    for (const [type, delivery] of [
      ["sent", "SENT"],
      ["suppressed", "SUPPRESSED"],
      ["delivered", "DELIVERED"],
      ["bounced", "BOUNCED"],
      ["complained", "COMPLAINED"],
    ] as const) {
      const ids = (await recipientsWith(broadcastId, type)).flatMap(
        (email) => idByEmail.get(email) ?? []
      )
      if (ids.length === 0) continue
      await db.newsletterRecipient.updateMany({
        where: { newsletterId: id, sendId, subscriberId: { in: ids } },
        data: { delivery },
      })
    }
    for (const email of await recipientsWith(broadcastId, "unsubscribed")) {
      const { count } = await db.newsletterSubscriber.updateMany({
        where: {
          email,
          unsubscribedAt: null,
          // Not if they signed up again since.
          confirmedAt: { lt: acceptedAt! },
        },
        data: { unsubscribedAt: new Date() },
      })
      if (count > 0) await forgetContact(email)
    }
  }
  await db.newsletter.update({
    where: { id },
    data: { checkedAt: new Date() },
  })
}

/** For a page: old numbers are better than none. */
export async function refreshDeliveriesQuietly(id: string) {
  try {
    await refreshDeliveries(id)
    return null
  } catch (error) {
    console.warn("[newsletter] couldn't ask Resend who got it", error)
    return error instanceof ResendError
      ? error.message
      : "Couldn’t ask Resend for news. These numbers may be old."
  }
}

/**
 * The worker, when it starts: sends every new entry of the changelog that
 * asks for it. Old ones never go out by themselves.
 */
export async function announceEditions(now: Date = new Date()) {
  const recent = editions.filter(
    ({ date }) =>
      now.getTime() - new Date(date).getTime() < newsletterSending.freshMs
  )
  for (const { newsletter: id } of recent) {
    if (await db.newsletter.findUnique({ where: { id } })) continue
    try {
      if (await startNewsletter(id, true)) {
        console.info("[newsletter] sending %s", id)
      }
    } catch (error) {
      // Nobody on the list yet: it stays in /admin/newsletter, not sent.
      if (error instanceof AppError && error.code === "CONFLICT") return
      throw error
    }
  }
}
