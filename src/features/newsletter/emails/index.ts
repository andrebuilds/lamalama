// The emails the worker sends for the newsletter, by template name. Imported
// by src/worker/render-email.tsx, so nothing here may be `server-only`.
import { NewsletterEmail } from "./newsletter-email"

export const newsletterEmailTemplates = {
  newsletter: NewsletterEmail,
}
