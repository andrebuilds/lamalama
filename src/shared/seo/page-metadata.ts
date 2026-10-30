import type { Metadata } from "next"

import { site } from "@/shared/config/site"

const image = {
  url: "/og-image.png",
  width: 1200,
  height: 630,
  alt: `${site.name}: ${site.tagline}`,
}

/**
 * Metadata for a public page: title, description, canonical URL and the
 * matching social cards. Next merges openGraph and twitter shallowly, so
 * the shared fields from the root layout are repeated here.
 */
export function pageMetadata({
  title,
  description,
  path,
}: {
  title: string
  description: string
  path: string
}): Metadata {
  const fullTitle = `${title} · ${site.name}`
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      locale: "en_US",
      siteName: site.name,
      url: path,
      title: fullTitle,
      description,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [{ url: image.url, alt: image.alt }],
    },
  }
}
