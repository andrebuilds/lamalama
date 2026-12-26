import type { Metadata } from "next"

import { ChangelogView } from "@/features/changelog"
import { NewsletterForm } from "@/features/newsletter"
import { JsonLd, breadcrumbStructuredData, pageMetadata } from "@/shared/seo"

export const metadata: Metadata = pageMetadata({
  title: "Changelog",
  description:
    "Every new feature, improvement and fix shipped to LamaLama, the free browser video editor for product videos: releases, dates and what changed.",
  path: "/changelog",
})

export default function ChangelogPage() {
  return (
    <>
      <JsonLd data={breadcrumbStructuredData("Changelog", "/changelog")} />
      <ChangelogView newsletter={<NewsletterForm />} />
    </>
  )
}
