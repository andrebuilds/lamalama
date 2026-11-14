/**
 * Starts the production web app from Next's standalone build (`npm start`).
 *
 * Railway bills the RAM a service holds, around the clock. `next start`
 * loads the whole Next CLI and node_modules; the standalone server loads
 * only the files the app traces, and needs about half the memory. `npm
 * start` also caps the heap at 384 MB: the container allows 8 GB, so V8
 * otherwise has little reason to give memory back.
 *
 * The standalone folder leaves out public/ and .next/static (meant for a
 * CDN), so they're copied in first. HOSTNAME is set by the container to its
 * own name; the server must listen on every interface instead.
 */
import { cpSync } from "node:fs"

const standalone = new URL("../.next/standalone/", import.meta.url)

cpSync(new URL("../public/", import.meta.url), new URL("public/", standalone), {
  recursive: true,
})
cpSync(
  new URL("../.next/static/", import.meta.url),
  new URL(".next/static/", standalone),
  { recursive: true }
)

process.env.HOSTNAME = "0.0.0.0"
await import(new URL("server.js", standalone).href)
