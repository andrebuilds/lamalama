"use server"

import { createHash } from "node:crypto"

import { revalidatePath } from "next/cache"
import { unstable_rethrow } from "next/navigation"

import { requireUser } from "@/features/auth"
import { newsletterLimits } from "@/shared/config/limits"
import { site } from "@/shared/config/site"
import { sendEmail } from "@/shared/email"
import { AppError } from "@/shared/lib/errors"
import { err, ok, toResultError, type Result } from "@/shared/lib/result"
import { consumeRateLimit } from "@/shared/rate-limit"

import { ConfirmNewsletterEmail } from "./emails/confirm-newsletter-email"
import { choiceSchema, requestSchema, tokenSchema } from "./schema"
import * as service from "./service"

const day = 24 * 60 * 60

/** The signed-in user's own choice, in Settings → Emails or at the start. */
export async function chooseNewsletter(
  input: unknown
): Promise<Result<{ subscribed: boolean }>> {
  try {
    const parsed = choiceSchema.safeParse(input)
    if (!parsed.success) throw new AppError("VALIDATION", "Choose on or off.")
    const { subscribed, source } = parsed.data

    const { user } = await requireUser()
    if (subscribed) await service.subscribe(user.email, source)
    else await service.unsubscribe({ email: user.email })
    revalidatePath("/settings/emails")
    return ok({ subscribed })
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

/**
 * The public form: emails a link that puts the address on the list. The
 * answer is the same whether or not the address is on it already, so the
 * form can't be used to find out who reads the newsletter.
 */
export async function requestNewsletter(input: unknown): Promise<Result<null>> {
  try {
    const parsed = requestSchema.safeParse(input)
    if (!parsed.success) {
      throw new AppError("VALIDATION", "Enter a valid email address.")
    }
    const { email, website } = parsed.data
    if (website) return ok(null) // a bot

    // Before looking the address up, so the limits say nothing about it.
    await consumeRateLimit({
      key: `newsletter:${createHash("sha256").update(email).digest("hex")}`,
      limit: newsletterLimits.requestsPerEmailPerDay,
      windowSeconds: day,
      message:
        "We already emailed this address today. Check your inbox and the spam folder.",
    })
    await consumeRateLimit({
      key: "newsletter:everybody",
      limit: newsletterLimits.requestsPerDay,
      windowSeconds: day,
      message: "Too many people signed up today. Try again tomorrow.",
    })

    const token = await service.requestSubscription(email)
    if (token) {
      await sendEmail({
        to: email,
        subject: `Confirm your ${site.name} newsletter`,
        react: (
          <ConfirmNewsletterEmail
            url={`${site.url}/newsletter/confirm/${token}`}
          />
        ),
      })
    }
    return ok(null)
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

/** The button behind the confirmation link. */
export async function confirmNewsletter(token: unknown): Promise<Result<null>> {
  try {
    const parsed = tokenSchema.safeParse(token)
    if (!parsed.success || !(await service.confirm(parsed.data))) {
      throw new AppError(
        "NOT_FOUND",
        "This link doesn’t work any more. Sign up again on the changelog page."
      )
    }
    return ok(null)
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

/** The button behind the link at the bottom of every newsletter. */
export async function leaveNewsletter(token: unknown): Promise<Result<null>> {
  try {
    const parsed = tokenSchema.safeParse(token)
    if (!parsed.success) {
      throw new AppError("NOT_FOUND", "This link isn’t complete.")
    }
    await service.unsubscribe({ token: parsed.data })
    return ok(null)
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}
