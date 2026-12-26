import { describe, expect, it } from "vitest"

import { renderEmailInChild } from "../worker"

// The real child process, as the worker starts it: react-dom refuses to
// render under the worker's "react-server" condition, so this is what
// keeps its emails working.
describe("renderEmailInChild", () => {
  it("renders a template to HTML and plain text", async () => {
    const url = "https://lamalama.video/exports/abc"
    const { html, text } = await renderEmailInChild("export-ready", {
      name: "Launch <video>",
      details: "16:9 · 0:42 · 10.4 MB",
      url,
    })
    expect(html).toContain("Launch &lt;video&gt;")
    expect(html).toContain(`href="${url}"`)
    expect(text).toContain("16:9 · 0:42 · 10.4 MB")
    expect(text).toContain(url)
  })

  it("rejects a template that doesn't exist", async () => {
    await expect(renderEmailInChild("nope", {})).rejects.toThrow(
      "Couldn't render the nope email"
    )
  })
})
