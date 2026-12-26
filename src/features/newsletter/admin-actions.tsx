"use server"

import { revalidatePath } from "next/cache"
import { unstable_rethrow } from "next/navigation"
import { z } from "zod"

import { writeAudit } from "@/features/admin"
import { requireAdmin } from "@/features/auth"
import { newsletterLimits } from "@/shared/config/limits"
import { site } from "@/shared/config/site"
import { sendEmail } from "@/shared/email"
import { AppError } from "@/shared/lib/errors"
import { err, ok, toResultError, type Result } from "@/shared/lib/result"
import { consumeRateLimit } from "@/shared/rate-limit"

import { NewsletterEmail } from "./emails/newsletter-email"
import { emailProps, findEdition } from "./lib/editions"
import { ResendError } from "./lib/resend"
import { retryNewsletter, startNewsletter } from "./sending"
import { removeSubscriber } from "./service"

// The staff console's buttons. Every action starts with requireAdmin(): a
// non-admin is redirected, the same as on the pages, and nothing runs.

const idSchema = z.string().min(1).max(100)

function parseId(id: unknown) {
  const parsed = idSchema.safeParse(id)
  if (!parsed.success) throw new AppError("NOT_FOUND", "It’s gone already.")
  return parsed.data
}

const failed = (error: unknown) =>
  // Resend's own words: only admins read them.
  error instanceof ResendError
    ? err(toResultError(new AppError("PROVIDER_FAILED", error.message)))
    : err(toResultError(error))

/** Send now (a first time), or Try again: which one, the server decides. */
export async function sendNewsletterNow(id: unknown): Promise<Result<null>> {
  try {
    const { user } = await requireAdmin()
    const newsletterId = parseId(id)
    const started = await startNewsletter(newsletterId, false)
    if (!started) await retryNewsletter(newsletterId)
    await writeAudit({
      action: started ? "newsletter.sent" : "newsletter.retried",
      actor: { id: user.id, name: user.name },
      targetId: newsletterId,
      message: `${user.name} ${started ? "sent" : "tried again to send"} the newsletter “${findEdition(newsletterId)?.title ?? newsletterId}”.`,
    })
    revalidatePath("/admin/newsletter", "layout")
    return ok(null)
  } catch (error) {
    unstable_rethrow(error)
    return failed(error)
  }
}

/** The same email, only to the admin who asks. */
export async function sendTestNewsletter(
  id: unknown
): Promise<Result<{ email: string }>> {
  try {
    const { user } = await requireAdmin()
    const edition = findEdition(parseId(id))
    if (!edition) throw new AppError("NOT_FOUND", "That newsletter is gone.")
    await consumeRateLimit({
      key: `newsletter-test:${user.id}`,
      limit: newsletterLimits.testsPerDay,
      windowSeconds: 24 * 60 * 60,
      message: `You’ve sent yourself ${newsletterLimits.testsPerDay} tests today. Try again tomorrow.`,
    })
    await sendEmail({
      to: user.email,
      subject: `[Test] ${edition.title}`,
      react: (
        <NewsletterEmail
          {...emailProps(edition, `${site.url}/settings/emails`)}
        />
      ),
    })
    return ok({ email: user.email })
  } catch (error) {
    unstable_rethrow(error)
    return failed(error)
  }
}

export async function removeNewsletterSubscriber(
  id: unknown
): Promise<Result<null>> {
  try {
    const { user } = await requireAdmin()
    const removed = await removeSubscriber(parseId(id))
    if (removed) {
      await writeAudit({
        action: "newsletter.subscriber-removed",
        actor: { id: user.id, name: user.name },
        // Not the address: the log is kept, and they're off our list.
        message: `${user.name} removed an address from the newsletter.`,
      })
    }
    revalidatePath("/admin/newsletter", "layout")
    return ok(null)
  } catch (error) {
    unstable_rethrow(error)
    return failed(error)
  }
}
