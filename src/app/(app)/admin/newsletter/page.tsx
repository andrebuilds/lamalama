import { MailIcon, SearchIcon, UsersIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"

import { listUsersParamsSchema } from "@/features/admin"
import { requireAdmin } from "@/features/auth"
import {
  countReaders,
  listNewsletters,
  listSubscribers,
  NewslettersTable,
  RefreshWhileSending,
  SubscribersTable,
} from "@/features/newsletter"
import { Button, buttonVariants } from "@/shared/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/shared/ui/empty"
import { Input } from "@/shared/ui/input"

export const metadata: Metadata = { title: "Newsletter · Admin" }

/** Search and page of the list live in the URL, like on the Users tab. */
export default async function AdminNewsletterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await requireAdmin()
  const params = listUsersParamsSchema.parse(await searchParams)
  const [newsletters, readers, { subscribers, total, page, pageCount }] =
    await Promise.all([
      listNewsletters(),
      countReaders(),
      listSubscribers(params),
    ])
  const sending = newsletters.some(
    ({ row }) => row?.status === "QUEUED" || row?.status === "SENDING"
  )
  const pageHref = (target: number) => {
    const query = new URLSearchParams()
    if (params.q) query.set("q", params.q)
    if (target > 1) query.set("page", String(target))
    return `/admin/newsletter?${query}`
  }

  return (
    <div className="flex flex-col gap-10">
      {sending && <RefreshWhileSending />}
      <section aria-labelledby="newsletters" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="newsletters" className="text-lg font-semibold">
            Newsletters
          </h2>
          <p className="text-sm text-muted-foreground">
            Changelog entries marked as a newsletter go out on their own after
            the deploy. Open one to see it, who got it, and to send it yourself.
          </p>
        </div>
        {newsletters.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <MailIcon />
              </EmptyMedia>
              <EmptyTitle>No newsletters yet</EmptyTitle>
              <EmptyDescription>
                Mark a changelog entry as a newsletter and it shows up here.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <NewslettersTable newsletters={newsletters} />
        )}
      </section>

      <section aria-labelledby="subscribers" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="subscribers" className="text-lg font-semibold">
            Subscribers
          </h2>
          <p className="text-sm text-muted-foreground">
            {readers} {readers === 1 ? "person gets" : "people get"} the
            newsletter. The others didn’t confirm or left, and are deleted by
            themselves.
          </p>
        </div>
        <form
          action="/admin/newsletter"
          role="search"
          className="flex flex-col gap-3 sm:flex-row"
        >
          <Input
            name="q"
            type="search"
            defaultValue={params.q}
            placeholder="Search by email"
            aria-label="Search subscribers"
            className="sm:max-w-sm"
          />
          <Button type="submit" variant="outline">
            <SearchIcon data-icon="inline-start" />
            Search
          </Button>
        </form>
        {subscribers.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <UsersIcon />
              </EmptyMedia>
              <EmptyTitle>Nobody here</EmptyTitle>
              <EmptyDescription>
                {params.q
                  ? `No address contains “${params.q}”.`
                  : "Nobody has asked for the newsletter yet."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <SubscribersTable subscribers={subscribers} />
        )}
        {pageCount > 1 && (
          <nav
            aria-label="Pages"
            className="flex items-center justify-between gap-3 text-sm text-muted-foreground"
          >
            <span>
              {total} addresses · page {page} of {pageCount}
            </span>
            <div className="flex gap-2">
              {page > 1 && (
                <Link
                  href={pageHref(page - 1)}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Previous
                </Link>
              )}
              {page < pageCount && (
                <Link
                  href={pageHref(page + 1)}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Next
                </Link>
              )}
            </div>
          </nav>
        )}
      </section>
    </div>
  )
}
