import { LogInIcon, UserPlusIcon } from "lucide-react"
import Link from "next/link"

import { getSession } from "@/features/auth"
import { site } from "@/shared/config/site"
import { LinkButton } from "@/shared/ui/link-button"
import { Logo } from "@/shared/ui/logo"
import { Separator } from "@/shared/ui/separator"

import { PlayWithLlama } from "../../_components/llama/play-with-llama"
import { LlamaRain } from "../../_components/llama-rain"
import { ResourcesMenu } from "./resources-menu"

export async function SiteHeader() {
  const session = await getSession()

  return (
    // Sticky: stays at the top while the page scrolls under it.
    <header className="sticky top-0 z-40 border-b bg-background">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6 md:px-8">
        <div className="flex items-center gap-1">
          <Link
            href="/"
            className="flex items-center gap-2 text-base font-semibold tracking-tight"
          >
            <Logo />
            {/* The mark alone on phones; the name stays the link's label. */}
            <span className="sr-only sm:not-sr-only">{site.name}</span>
          </Link>
          {/* Short of the header's edges, like the app header's. */}
          <Separator
            orientation="vertical"
            className="mx-2 sm:mx-3 data-vertical:h-5 data-vertical:self-auto"
          />
          <PlayWithLlama />
          <LlamaRain />
          <ResourcesMenu />
        </div>
        <nav aria-label="Account" className="flex items-center gap-2 sm:gap-3">
          {session ? (
            <LinkButton href="/dashboard">Dashboard</LinkButton>
          ) : (
            <>
              <LinkButton href="/sign-in" variant="ghost" icon={<LogInIcon />}>
                Sign in
              </LinkButton>
              <LinkButton href="/sign-up" icon={<UserPlusIcon />}>
                Sign up
              </LinkButton>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}
