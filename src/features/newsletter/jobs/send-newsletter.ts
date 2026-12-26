import "server-only"

import { db } from "@/shared/db"
import { renderEmailInChild } from "@/shared/email/worker"

import type { newsletterEmailTemplates } from "../emails"
import {
  emailProps,
  findEdition,
  unsubscribePlaceholder,
} from "../lib/editions"
import {
  broadcastStatus,
  createDraft,
  forgetContact,
  ResendError,
  sendDraft,
  syncAudience,
} from "../lib/resend"
import { onTheList } from "../service"

/**
 * Hands one send to Resend. Every step is saved before the next, so a
 * retry (or a crash) picks up where it stopped and nobody gets it twice:
 * the draft's id is stored before the draft is sent, and a draft can only
 * be sent once.
 */
export async function sendNewsletter(
  { sendId }: { sendId: string },
  { isLastAttempt }: { signal: AbortSignal; isLastAttempt: boolean }
) {
  const send = await db.newsletterSend.findUnique({ where: { id: sendId } })
  if (!send || send.acceptedAt) return
  const { newsletterId } = send
  try {
    await db.newsletter.update({
      where: { id: newsletterId },
      data: { status: "SENDING", errorMessage: null },
    })
    const broadcastId =
      send.broadcastId ?? (await prepare(sendId, newsletterId))
    if (broadcastId && (await broadcastStatus(broadcastId)) === "draft") {
      await sendDraft(broadcastId)
    }
    const now = new Date()
    await db.$transaction([
      db.newsletterSend.update({
        where: { id: sendId },
        data: { acceptedAt: now },
      }),
      db.newsletter.update({
        where: { id: newsletterId },
        data: { status: "SENT", sentAt: now },
      }),
    ])
  } catch (error) {
    const permanent = error instanceof ResendError && error.permanent
    if (permanent || isLastAttempt) {
      await db.newsletter.update({
        where: { id: newsletterId },
        data: {
          status: "FAILED",
          errorMessage:
            error instanceof ResendError
              ? error.message
              : "Something went wrong on our side. The worker's logs say more.",
        },
      })
    }
    if (!permanent) throw error
    console.error("[newsletter] couldn't send %s", newsletterId, error)
  }
}

/** Resend's audience, then the draft. Null if nobody is left to send to. */
async function prepare(sendId: string, newsletterId: string) {
  const edition = findEdition(newsletterId)
  if (!edition) {
    throw new ResendError(
      "Its changelog entry is gone, so there’s no text.",
      true
    )
  }
  const recipients = await db.newsletterRecipient.findMany({
    where: { sendId, delivery: "PENDING", subscriber: onTheList },
    select: { subscriber: true },
  })
  const everybody = new Set(
    (
      await db.newsletterSubscriber.findMany({
        where: onTheList,
        select: { email: true },
      })
    ).map(({ email }) => email)
  )
  const { segmentId, left } = await syncAudience(
    recipients.map(({ subscriber }) => ({
      email: subscriber.email,
      confirmedAt: subscriber.confirmedAt!,
      syncedAt: subscriber.syncedAt,
    })),
    (email) => everybody.has(email)
  )

  const now = new Date()
  const gone = new Set(left)
  const ids = (who: (email: string) => boolean) =>
    recipients
      .filter(({ subscriber }) => who(subscriber.email))
      .map(({ subscriber }) => subscriber.id)
  const readers = ids((email) => !gone.has(email))
  await db.$transaction([
    db.newsletterSubscriber.updateMany({
      where: { id: { in: ids((email) => gone.has(email)) } },
      data: { unsubscribedAt: now },
    }),
    db.newsletterSubscriber.updateMany({
      where: { id: { in: readers } },
      data: { syncedAt: now },
    }),
    db.newsletterRecipient.updateMany({
      where: { sendId, delivery: "PENDING", subscriberId: { notIn: readers } },
      data: { delivery: "SKIPPED" },
    }),
  ])
  for (const email of left) await forgetContact(email)
  if (readers.length === 0) return null

  const { html, text } = await renderEmailInChild(
    "newsletter" satisfies keyof typeof newsletterEmailTemplates,
    emailProps(edition, unsubscribePlaceholder)
  )
  const broadcastId = await createDraft({
    segmentId,
    name: `${newsletterId} · ${sendId}`,
    subject: edition.title,
    html,
    text,
  })
  await db.newsletterSend.update({
    where: { id: sendId },
    data: { broadcastId },
  })
  return broadcastId
}
