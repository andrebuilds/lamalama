/**
 * Renders one email for the job worker, in its own process and without the
 * "react-server" condition (see src/shared/email/worker.ts for why). Reads
 * {"template", "props"} on stdin, writes {"html", "text"} on stdout.
 */
import { text } from "node:stream/consumers"

import { render } from "@react-email/components"
import { createElement, type ComponentType } from "react"

import { exportEmailTemplates } from "@/features/exports/emails"
import { newsletterEmailTemplates } from "@/features/newsletter/emails"

// Every email the worker sends. A template imports nothing `server-only`.
const templates: Record<string, ComponentType<never>> = {
  ...exportEmailTemplates,
  ...newsletterEmailTemplates,
}

async function main() {
  const { template, props } = JSON.parse(await text(process.stdin)) as {
    template: string
    props: object
  }
  const Template = Object.hasOwn(templates, template)
    ? (templates[template] as ComponentType<object>)
    : undefined
  if (!Template) throw new Error(`Unknown email template: ${template}`)

  const element = createElement(Template, props)
  process.stdout.write(
    JSON.stringify({
      html: await render(element),
      text: await render(element, { plainText: true }),
    })
  )
}

main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
