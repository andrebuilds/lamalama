import { site } from "@/shared/config/site"
import { renderEmail } from "@/shared/email"

import { NewsletterEmail } from "../emails/newsletter-email"
import { emailProps, type Edition } from "../lib/editions"

/** The email as readers see it, in a frame of its own (its links are off). */
export async function NewsletterPreview({ edition }: { edition: Edition }) {
  const { html } = await renderEmail(
    <NewsletterEmail {...emailProps(edition, `${site.url}/settings/emails`)} />
  )
  return (
    <iframe
      title={`Preview of ${edition.title}`}
      srcDoc={html}
      sandbox=""
      className="h-[36rem] w-full rounded-lg border bg-white"
    />
  )
}
