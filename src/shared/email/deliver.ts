import "server-only"

import { Resend } from "resend"

import { env } from "@/shared/config/env"
import { AppError } from "@/shared/lib/errors"

let client: Resend | undefined
const resend = () => (client ??= new Resend(env.RESEND_API_KEY))

/** Sends a rendered email. Throws PROVIDER_FAILED if Resend rejects it. */
export async function deliverEmail(input: {
  to: string
  subject: string
  html: string
  text: string
}) {
  const { error } = await resend().emails.send({
    from: env.EMAIL_FROM,
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
  })

  if (error) {
    throw new AppError(
      "PROVIDER_FAILED",
      "We couldn't send that email. Try again in a moment.",
      { cause: error }
    )
  }
}
