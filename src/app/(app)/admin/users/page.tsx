import { SearchIcon, UsersIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"

import { listUsers, listUsersParamsSchema, UsersTable } from "@/features/admin"
import { requireAdmin } from "@/features/auth"
import { cn } from "@/shared/lib/utils"
import { Button, buttonVariants } from "@/shared/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/shared/ui/empty"
import { Input } from "@/shared/ui/input"

export const metadata: Metadata = { title: "Users · Admin" }

/** Search and page live in the URL (?q=…&page=…), so links and reloads keep them. */
export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { user } = await requireAdmin()
  const params = listUsersParamsSchema.parse(await searchParams)
  const { users, total, page, pageCount } = await listUsers(params)

  const pageHref = (target: number) => {
    const query = new URLSearchParams()
    if (params.q) query.set("q", params.q)
    if (target > 1) query.set("page", String(target))
    const search = query.toString()
    return search ? `/admin/users?${search}` : "/admin/users"
  }

  return (
    <div className="flex flex-col gap-6">
      <form
        action="/admin/users"
        role="search"
        className="flex flex-col gap-3 sm:flex-row"
      >
        <Input
          name="q"
          type="search"
          defaultValue={params.q}
          placeholder="Search by name or email"
          aria-label="Search users"
          className="sm:max-w-sm"
        />
        <Button type="submit" variant="outline">
          <SearchIcon data-icon="inline-start" />
          Search
        </Button>
      </form>

      {users.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UsersIcon />
            </EmptyMedia>
            <EmptyTitle>No users found</EmptyTitle>
            <EmptyDescription>
              {params.q
                ? `Nobody’s name or email contains “${params.q}”.`
                : "Nobody has signed up yet."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <UsersTable users={users} currentUserId={user.id} />
      )}

      <nav
        aria-label="Pages"
        className="flex items-center justify-between gap-3 text-sm text-muted-foreground"
      >
        <span>
          {total} {total === 1 ? "user" : "users"} · page {page} of {pageCount}
        </span>
        <div className="flex gap-2">
          <PageLink href={pageHref(page - 1)} disabled={page <= 1}>
            Previous
          </PageLink>
          <PageLink href={pageHref(page + 1)} disabled={page >= pageCount}>
            Next
          </PageLink>
        </div>
      </nav>
    </div>
  )
}

function PageLink({
  href,
  disabled,
  children,
}: {
  href: string
  disabled: boolean
  children: React.ReactNode
}) {
  const className = cn(buttonVariants({ variant: "outline", size: "sm" }))
  if (disabled) {
    return (
      <span
        aria-disabled
        className={cn(className, "pointer-events-none opacity-50")}
      >
        {children}
      </span>
    )
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  )
}
