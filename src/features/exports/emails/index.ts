// The emails the worker sends for exports, by template name. Imported by
// src/worker/render-email.tsx, so nothing here may be `server-only`.
import { ExportFailedEmail } from "./export-failed-email"
import { ExportReadyEmail } from "./export-ready-email"

export const exportEmailTemplates = {
  "export-ready": ExportReadyEmail,
  "export-failed": ExportFailedEmail,
}
