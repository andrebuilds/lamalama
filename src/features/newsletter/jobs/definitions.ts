import { z } from "zod"

import { defineJob } from "@/shared/jobs/define"

/**
 * Hands one newsletter to Resend. Slow on purpose (a few requests a second,
 * two per new reader): half an hour covers the thousand contacts of the
 * free plan.
 */
export const sendNewsletterJob = defineJob({
  name: "newsletter.send",
  schema: z.object({ sendId: z.string().min(1) }),
  policy: {
    retryLimit: 2,
    retryDelaySeconds: 60,
    timeoutSeconds: 30 * 60,
    queuePolicy: "stately",
  },
})
