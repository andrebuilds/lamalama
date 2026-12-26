import type { Metadata } from "next"

import { getSubscriberByToken, NewsletterLinkCard } from "@/features/newsletter"

import { DeadLink } from "../../_components/dead-link"

export const metadata: Metadata = {
  title: "Unsubscribe from the newsletter",
  // Private links: never in search results, nor in other sites' logs.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
}

export default async function LeaveNewsletterPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const subscriber = await getSubscriberByToken(token)
  if (!subscriber) {
    return (
      <DeadLink text="This address isn’t on our list: you won’t get the newsletter." />
    )
  }
  return (
    <NewsletterLinkCard
      kind="leave"
      token={token}
      email={subscriber.email}
      done={subscriber.state === "left"}
    />
  )
}
