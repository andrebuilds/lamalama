import { exportJobs } from "@/features/exports/jobs"
import { footageJobs, footageMaintenance } from "@/features/footage/jobs"
import {
  newsletterJobs,
  newsletterMaintenance,
} from "@/features/newsletter/jobs"
import type { MaintenanceTask, RegisteredJob } from "@/shared/jobs/worker"
import { retentionMaintenance } from "@/shared/retention"

/**
 * Every job the worker runs. Features export theirs from
 * `@/features/<name>/jobs` (the worker's only way into a feature besides
 * its index, which also carries UI code).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- jobs have different payload types
export const registrations: RegisteredJob<any>[] = [
  ...footageJobs,
  ...exportJobs,
  ...newsletterJobs,
]

export const maintenance: MaintenanceTask[] = [
  ...footageMaintenance,
  ...newsletterMaintenance,
  ...retentionMaintenance,
]
