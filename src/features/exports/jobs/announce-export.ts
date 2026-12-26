import "server-only"

import { exportEmailsPerDay, userLimits } from "@/shared/config/limits"
import { site } from "@/shared/config/site"
import { sendWorkerEmail } from "@/shared/email/worker"
import { isAppError } from "@/shared/lib/errors"
import { logValue } from "@/shared/lib/log-value"
import { consumeRateLimit } from "@/shared/rate-limit"

import type { exportEmailTemplates } from "../emails"
import { exportDetails, subjectName } from "../lib/email-text"
import { getExportToAnnounce } from "../service"

type Templates = typeof exportEmailTemplates
type Props<T extends keyof Templates> = Parameters<Templates[T]>[0]

const day = 24 * 60 * 60

/**
 * Emails whoever started an export that it's ready, or that it failed.
 * Never throws: the export is done either way, and a retry of the job
 * would render it again.
 */
export async function announceExport(exportId: string) {
  try {
    const done = await getExportToAnnounce(exportId)
    if (!done || (done.status !== "READY" && done.status !== "FAILED")) return
    const { requestedBy } = done
    const message = "Export emails are over today's limit."
    await consumeRateLimit({
      key: `export-emails-by-user:${requestedBy.id}`,
      limit: userLimits.exportEmailsPerDay,
      windowSeconds: day,
      message,
    })
    await consumeRateLimit({
      key: "export-emails",
      limit: exportEmailsPerDay,
      windowSeconds: day,
      message,
    })

    const name = subjectName(done.name)
    const url = `${site.url}/exports/${done.id}`
    if (done.status === "READY") {
      await sendWorkerEmail({
        to: requestedBy.email,
        subject: `“${name}” is ready to download`,
        template: "export-ready" satisfies keyof Templates,
        props: {
          name,
          details: exportDetails(done),
          url,
        } satisfies Props<"export-ready">,
      })
    } else {
      await sendWorkerEmail({
        to: requestedBy.email,
        subject: `We couldn’t export “${name}”`,
        template: "export-failed" satisfies keyof Templates,
        props: {
          name,
          reason: done.errorMessage ?? "Try again in a few minutes.",
          url,
        } satisfies Props<"export-failed">,
      })
    }
  } catch (error) {
    if (isAppError(error) && error.code === "RATE_LIMITED") {
      console.info(
        "[exports] no email for %s: %s",
        logValue(exportId),
        error.message
      )
      return
    }
    console.warn("[exports] couldn't email about %s", logValue(exportId), error)
  }
}
