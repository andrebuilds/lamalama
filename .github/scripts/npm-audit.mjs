// Fails when a production dependency has a high or critical advisory,
// unless .github/audit-allowlist.json lists it with a reason and a date
// that hasn't passed. Prints every advisory either way.
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"

const allowlist = JSON.parse(
  readFileSync(new URL("../audit-allowlist.json", import.meta.url), "utf8")
).advisories
const today = new Date().toISOString().slice(0, 10)

let report
try {
  report = execFileSync("npm", ["audit", "--omit=dev", "--json"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  })
} catch (error) {
  // npm audit exits 1 when it finds anything; the JSON is still on stdout.
  report = error.stdout
}
const { vulnerabilities = {} } = JSON.parse(report)

const blocking = []
for (const [name, entry] of Object.entries(vulnerabilities)) {
  for (const via of entry.via) {
    if (typeof via !== "object") continue
    const id = via.url.split("/").pop()
    const serious = via.severity === "high" || via.severity === "critical"
    const allowed = allowlist.find((item) => item.id === id)
    let status = "ok (below high)"
    if (serious && allowed && allowed.expires >= today) {
      status = `allowed until ${allowed.expires}`
    } else if (serious) {
      status = allowed
        ? `allowlist entry expired on ${allowed.expires}`
        : "BLOCKING"
      blocking.push(id)
    }
    console.log(`${name} ${via.severity} ${id}: ${via.title} [${status}]`)
  }
}

if (blocking.length > 0) {
  console.log(
    `::error::${blocking.length} high or critical advisory(ies) in production dependencies: ${blocking.join(", ")}. Update the dependency, or add a justified entry with an expiry to .github/audit-allowlist.json.`
  )
  process.exit(1)
}
console.log(
  "No unreviewed high or critical advisories in production dependencies."
)
