import "server-only"

import { render } from "@react-email/components"

import { deliverEmail } from "./deliver"

/**
 * A React Email template as HTML and plain text. For the web app only: the
 * job worker can't render React (see worker.ts).
 */
export async function renderEmail(react: React.ReactElement) {
  const [html, text] = await Promise.all([
    render(react),
    render(react, { plainText: true }),
  ])
  return { html, text }
}

/**
 * Sends a React Email template as HTML with a plain-text alternative.
 * Throws PROVIDER_FAILED if Resend rejects the message.
 */
export async function sendEmail(input: {
  to: string
  subject: string
  react: React.ReactElement
}) {
  const { html, text } = await renderEmail(input.react)
  await deliverEmail({ to: input.to, subject: input.subject, html, text })
}
