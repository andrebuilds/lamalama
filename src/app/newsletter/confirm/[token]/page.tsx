import type { Metadata } from "next"

import { getSubscriberByToken, NewsletterLinkCard } from "@/features/newsletter"

import { DeadLink } from "../../_components/dead-link"

export const metadata: Metadata = {
  title: "Confirm the newsletter",
  // Private links: never in search results, nor in other sites' logs.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
}

export default async function ConfirmNewsletterPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const subscriber = await getSubscriberByToken(token)
  if (
    !subscriber ||
    subscriber.state === "expired" ||
    subscriber.state === "left"
  ) {
    return (
      <DeadLink text="Confirmation links last 7 days. Sign up again on the changelog page and we’ll send you a new one." />
    )
  }
  return (
    <NewsletterLinkCard
      kind="confirm"
      token={token}
      email={subscriber.email}
      done={subscriber.state === "subscribed"}
    />
  )
}
