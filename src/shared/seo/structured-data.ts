import { site } from "@/shared/config/site"

/** Home → page breadcrumb, so search results show the page's place. */
export function breadcrumbStructuredData(name: string, path: string) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: site.name,
        item: new URL("/", site.url).href,
      },
      {
        "@type": "ListItem",
        position: 2,
        name,
        item: new URL(path, site.url).href,
      },
    ],
  }
}
