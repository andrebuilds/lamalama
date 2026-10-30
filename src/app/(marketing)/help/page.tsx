import type { Metadata } from "next"

import { HelpCenterView } from "@/features/help"
import { JsonLd, breadcrumbStructuredData, pageMetadata } from "@/shared/seo"

export const metadata: Metadata = pageMetadata({
  title: "Help Center",
  description:
    "Learn how to make product videos with LamaLama: record or upload your app, direct it with AI, join clips, export MP4s, share links and work as a team.",
  path: "/help",
})

export default function HelpCenterPage() {
  return (
    <>
      <JsonLd data={breadcrumbStructuredData("Help Center", "/help")} />
      <HelpCenterView />
    </>
  )
}
