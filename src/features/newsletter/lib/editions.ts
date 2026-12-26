import "server-only"

import { releases, type Release } from "@/features/changelog/server"

/** A changelog entry that goes out as a newsletter. */
export type Edition = Release & { newsletter: string }

export const editions = releases.filter((release): release is Edition =>
  Boolean(release.newsletter)
)

export const findEdition = (id: string) =>
  editions.find((edition) => edition.newsletter === id)

/** Resend puts each reader's own link here, and the one-click header. */
export const unsubscribePlaceholder = "{{{RESEND_UNSUBSCRIBE_URL}}}"

export const emailProps = (edition: Edition, unsubscribeUrl: string) => ({
  title: edition.title,
  description: edition.description,
  changes: edition.changes,
  unsubscribeUrl,
})
