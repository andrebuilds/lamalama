// A pull request that changes what users get (a `feat`, `fix` or `perf`
// title, or a breaking change, touching the app) must add a line under
// "## [Unreleased]" in CHANGELOG.md. The label `skip-changelog` opts out,
// for changes users never notice.
import { execFileSync } from "node:child_process"

const { PR_TITLE = "", BASE_SHA, HEAD_SHA, LABELS = "" } = process.env

if (LABELS.split(",").includes("skip-changelog")) {
  console.log("Label skip-changelog: not checked.")
  process.exit(0)
}

const type = PR_TITLE.match(/^(\w+)(?:\([^)]*\))?(!)?:/) ?? []
const userFacing = ["feat", "fix", "perf"].includes(type[1]) || type[2] === "!"
if (!userFacing) {
  console.log(`"${PR_TITLE}" is not a user-facing change: not checked.`)
  process.exit(0)
}

const changed = execFileSync(
  "git",
  ["diff", "--name-only", `${BASE_SHA}...${HEAD_SHA}`],
  { encoding: "utf8" }
)
  .split("\n")
  .filter(Boolean)

const touchesApp = changed.some((file) => /^(src|prisma|public)\//.test(file))
if (!touchesApp) {
  console.log("The app is not changed: not checked.")
  process.exit(0)
}

if (!changed.includes("CHANGELOG.md")) {
  console.log(
    '::error file=CHANGELOG.md::Add what changed for users under "## [Unreleased]" in CHANGELOG.md (and on /changelog if it is worth announcing), or add the label skip-changelog.'
  )
  process.exit(1)
}
console.log("CHANGELOG.md is updated.")
