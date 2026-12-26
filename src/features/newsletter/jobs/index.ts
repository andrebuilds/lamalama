// The worker's entry into the newsletter slice (its index.ts carries UI code
// the worker must not load).
import "server-only"

import { handle, type MaintenanceTask } from "@/shared/jobs/worker"

import { announceEditions } from "../sending"
import { sendNewsletterJob } from "./definitions"
import { sendNewsletter } from "./send-newsletter"

export const newsletterJobs = [handle(sendNewsletterJob, sendNewsletter)]

export const newsletterMaintenance: MaintenanceTask[] = [
  {
    // Runs when the worker starts, so right after a deploy that brings a
    // new entry, and whenever it wakes. No timer of its own: the database
    // stays asleep.
    name: "newsletter.announce",
    everyMs: 6 * 60 * 60 * 1000,
    run: announceEditions,
  },
]
