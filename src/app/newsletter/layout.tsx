import Link from "next/link"

import { site } from "@/shared/config/site"
import { Logo } from "@/shared/ui/logo"

/** The pages behind the newsletter's links: a card under the logo. */
export default function NewsletterLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-md flex-col gap-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 self-center text-lg font-semibold tracking-tight"
        >
          <Logo className="size-9" />
          {site.name}
        </Link>
        {children}
      </div>
    </main>
  )
}
