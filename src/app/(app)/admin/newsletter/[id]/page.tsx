import { ArrowLeftIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { formatDateTime } from "@/features/admin"
import { requireAdmin } from "@/features/auth"
import {
  countReaders,
  getNewsletter,
  NewsletterActions,
  NewsletterPreview,
  RecipientsTable,
  refreshDeliveriesQuietly,
  RefreshWhileSending,
  statusLabels,
} from "@/features/newsletter"
import { Alert, AlertDescription, AlertTitle } from "@/shared/ui/alert"
import { Badge } from "@/shared/ui/badge"

export const metadata: Metadata = { title: "Newsletter · Admin" }

/** One newsletter: the email itself, and what happened to each address. */
export default async function AdminNewsletterDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requireAdmin()
  const id = decodeURIComponent((await params).id)
  const problem = await refreshDeliveriesQuietly(id)
  const [newsletter, readers] = await Promise.all([
    getNewsletter(id),
    countReaders(),
  ])
  if (!newsletter) notFound()
  const { title, edition, row, moving, recipients } = newsletter

  const status = row?.status ?? "NOT_SENT"
  const missed = recipients.filter(
    ({ delivery }) => delivery === "PENDING"
  ).length
  const send = !row
    ? readers > 0 && edition
      ? { kind: "first" as const, count: readers }
      : null
    : !moving && missed > 0
      ? { kind: "retry" as const, count: missed }
      : null

  return (
    <div className="flex flex-col gap-8">
      {moving && <RefreshWhileSending />}
      <div className="flex flex-col gap-4">
        <Link
          href="/admin/newsletter"
          className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon className="size-4" aria-hidden />
          All newsletters
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-2">
            <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <Badge variant={statusLabels[status].variant}>
                {statusLabels[status].text}
              </Badge>
              {row?.sentAt && (
                <span>
                  {formatDateTime(row.sentAt)}
                  {row.automatic && ", automatically"}
                </span>
              )}
              {!row && readers === 0 && <span>Nobody is on the list yet</span>}
            </div>
          </div>
          <NewsletterActions
            id={id}
            title={title}
            send={send}
            canTest={edition !== null}
          />
        </div>
        {row?.status === "FAILED" && (
          <Alert variant="destructive">
            <AlertTitle>It didn’t go out</AlertTitle>
            <AlertDescription>
              {row.errorMessage ?? "The worker’s logs say why."}
            </AlertDescription>
          </Alert>
        )}
        {problem && row?.status === "SENT" && (
          <Alert>
            <AlertTitle>The list below may be old</AlertTitle>
            <AlertDescription>{problem}</AlertDescription>
          </Alert>
        )}
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="preview" className="flex flex-col gap-3">
          <h3 id="preview" className="font-semibold">
            The email
          </h3>
          {edition ? (
            <NewsletterPreview edition={edition} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Its entry is no longer in the changelog.
            </p>
          )}
        </section>
        <section
          aria-labelledby="recipients"
          className="flex min-w-0 flex-col gap-3"
        >
          <h3 id="recipients" className="font-semibold">
            Who got it
          </h3>
          {recipients.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {row
                ? "Everyone it was for has since left the newsletter."
                : "Every address shows up here once it’s sent."}
            </p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                Straight from Resend, starting 5 minutes after it’s sent. It can
                take 20 minutes to catch up.
              </p>
              <RecipientsTable recipients={recipients} />
            </>
          )}
        </section>
      </div>
    </div>
  )
}
