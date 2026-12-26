import { cn } from "@/shared/lib/utils"
import { Badge } from "@/shared/ui/badge"

import { releases, type ChangeType } from "../lib/releases"
import { releaseIcons } from "./release-icons"

const changeTypes: Record<ChangeType, { label: string; className: string }> = {
  new: {
    label: "New",
    className:
      "border-emerald-600/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
  },
  improved: {
    label: "Improved",
    className: "border-sky-600/35 bg-sky-500/10 text-sky-800 dark:text-sky-300",
  },
  fixed: {
    label: "Fixed",
    className:
      "border-amber-600/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  },
}

// UTC, so the server's time zone can't move a release to the day before.
const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
})

/**
 * The public changelog: a timeline of releases, newest first. The header
 * keeps clear of the marketing layout's llama on the right, and the bottom
 * padding leaves the footer llama room to stand below the list.
 */
export function ChangelogView({
  newsletter,
}: {
  /** The signup form, from the page (slices don't nest). */
  newsletter?: React.ReactNode
}) {
  return (
    // Same frame as the Help Center, so the Resources pages line up.
    <div className="mx-auto max-w-5xl px-4 pt-16 pb-24 sm:px-6 sm:pt-20 md:px-8 lg:pb-80">
      <header className="flex max-w-3xl flex-col gap-3 lg:pr-48">
        <p className="text-sm font-medium text-muted-foreground">Changelog</p>
        <h1 className="text-4xl font-semibold tracking-tight text-balance">
          What&apos;s new in LamaLama
        </h1>
        <p className="text-lg text-muted-foreground">
          Every feature, improvement and fix we ship, newest first.
        </p>
      </header>
      {newsletter}

      <div className="relative mt-10 lg:mt-14">
        {/* The timeline's spine, behind the release icons. */}
        <div
          aria-hidden
          className="absolute top-5 bottom-0 left-5 hidden w-px bg-border md:block"
        />
        <ol className="flex flex-col gap-8 sm:gap-10">
          {releases.map((release, index) => {
            const Icon = releaseIcons[release.icon]
            return (
              <li
                key={`${release.version}-${release.date}`}
                className="relative animate-in duration-500 fill-mode-both fade-in slide-in-from-bottom-3 motion-reduce:animate-none md:pl-16"
                style={{ animationDelay: `${Math.min(index * 60, 360)}ms` }}
              >
                <span className="absolute top-1 left-0 hidden size-10 items-center justify-center rounded-full border bg-background shadow-sm md:flex">
                  <Icon className="size-4" aria-hidden />
                </span>

                <article className="rounded-lg border bg-card p-5 shadow-sm sm:p-7">
                  <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
                    <span className="flex size-8 items-center justify-center rounded-md border md:hidden">
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <Badge variant="outline">{release.version}</Badge>
                    <time
                      dateTime={release.date}
                      className="text-sm text-muted-foreground"
                    >
                      {dateFormat.format(new Date(release.date))}
                    </time>
                  </div>

                  <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
                    {release.title}
                  </h2>
                  <p className="mt-2 leading-7 text-muted-foreground">
                    {release.description}
                  </p>

                  <ul className="mt-5 flex flex-col gap-3">
                    {release.changes.map((change) => {
                      const type = changeTypes[change.type]
                      return (
                        <li
                          key={change.text}
                          className="flex items-start gap-3"
                        >
                          <Badge
                            variant="outline"
                            className={cn(
                              "mt-0.5 w-20 shrink-0 justify-center",
                              type.className
                            )}
                          >
                            {type.label}
                          </Badge>
                          <span className="text-sm leading-6">
                            {change.text}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </article>
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}
