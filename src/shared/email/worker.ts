// Emails sent by the job worker. Imported as "@/shared/email/worker".
import "server-only"

import { execFile } from "node:child_process"
import { join } from "node:path"

import { deliverEmail } from "./deliver"

const renderTimeoutMs = 60_000

/**
 * Renders a template of src/worker/render-email.tsx in a short-lived child
 * process. The worker runs with the "react-server" condition (so modules
 * marked `server-only` load outside Next), and with it react-dom refuses to
 * render to HTML: the child runs without the condition. It gets the
 * template's props on stdin and none of our secrets.
 */
export async function renderEmailInChild(
  template: string,
  props: object
): Promise<{ html: string; text: string }> {
  const stdout = await new Promise<string>((resolve, reject) => {
    const child = execFile(
      process.execPath,
      ["--import", "tsx", join("src", "worker", "render-email.tsx")],
      {
        timeout: renderTimeoutMs,
        maxBuffer: 4 * 1024 * 1024,
        env: {
          NODE_ENV: process.env.NODE_ENV,
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          TMPDIR: process.env.TMPDIR,
          NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
        },
      },
      (error, out, stderr) =>
        error
          ? reject(
              new Error(`Couldn't render the ${template} email: ${stderr}`, {
                cause: error,
              })
            )
          : resolve(out)
    )
    child.stdin?.end(JSON.stringify({ template, props }))
  })
  return JSON.parse(stdout) as { html: string; text: string }
}

/** sendEmail for the job worker: a template's name and props, not JSX. */
export async function sendWorkerEmail(input: {
  to: string
  subject: string
  template: string
  props: object
}) {
  const { html, text } = await renderEmailInChild(input.template, input.props)
  await deliverEmail({ to: input.to, subject: input.subject, html, text })
}
