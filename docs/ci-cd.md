# CI/CD

How a change gets from a branch to lamalama.video, and what checks it on the way.

## The flow

1. **Branch and pull request.** Every change, docs included, goes through a short-lived branch (`feat/…`, `fix/…`, `ci/…`, `docs/…`) and a pull request into `main`. No direct pushes.
2. **Checks.** CI and Security run on the pull request. `CI ok` and `Security ok` are the two required checks: each one passes only when every job it needs is green or was not needed.
3. **Squash and merge.** The pull request title becomes the commit on `main`, so it follows [Conventional Commits](https://www.conventionalcommits.org) (`feat: …`, `fix(editor): …`). GitHub signs the squash commit.
4. **Deploy.** Railway deploys `main` to production, the web app and the worker, once every check on that commit has passed ("Wait for CI"). Before the web app starts, its pre-deploy command applies the new database migrations, and Railway waits for `/api/health` before switching traffic.
5. **Smoke test.** When Railway reports the web deployment as successful, `smoke.yml` checks the live site: health, public pages, the sign-in redirect and the security headers. A failure emails the owner.
6. **Release.** A pull request that moves the `[Unreleased]` changes into a new `## [X.Y.Z]` section of `CHANGELOG.md` and sets the same `version` in `package.json` publishes release `vX.Y.Z` when it is merged.

## Workflows

| Workflow        | When                                | What it does                                                                                                                                                                                                                                   |
| --------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`        | pull requests, `main`               | Lint, types, formatting, unit, database and storage tests, build; migrations checked against the schema; Playwright end-to-end (desktop on pull requests, desktop and 375px on `main`); worker image build; workflow lint; changelog; PR title |
| `security.yml`  | pull requests, `main`, every Monday | CodeQL (TypeScript and workflows), gitleaks, `npm audit` of production dependencies (exceptions with reason and expiry in `.github/audit-allowlist.json`), dependency review (public repository), secrets only in environments                 |
| `release.yml`   | `main`, when the version changes    | Tags `vX.Y.Z` and publishes the GitHub release with its CHANGELOG section                                                                                                                                                                      |
| `smoke.yml`     | after each production web deploy    | Checks the live site                                                                                                                                                                                                                           |
| `scorecard.yml` | `main`, every Monday (public repo)  | OpenSSF Scorecard, shown as a badge in the README                                                                                                                                                                                              |
| `pr-labels.yml` | pull requests                       | Labels by area (`.github/labeler.yml`) and by kind (from the title)                                                                                                                                                                            |

Jobs a pull request doesn't need are skipped: a docs-only change runs in a minute. On `main` everything runs, because `main` is what gets deployed.

## Rules the pipeline enforces

- **No secrets in CI.** Every test runs against a Postgres service container and a local SeaweedFS S3 server, with placeholder values. Pull requests from forks get read access to the code and nothing else. A job may use a secret only inside a GitHub environment, and `secrets: inherit` is refused (`.github/scripts/check-secrets-usage.py`).
- **Least privilege.** Every workflow starts from `contents: read` and each job asks only for what it needs. Actions are pinned to commit SHAs and Dependabot keeps them current; checkouts don't keep the token.
- **Migrations are append-only.** An applied migration is never edited, renamed or deleted, and `schema.prisma` must match what the migrations build.
- **User-facing changes are logged.** A `feat`, `fix` or `perf` pull request that changes the app adds a line under `## [Unreleased]` in `CHANGELOG.md`, or carries the label `skip-changelog`.
- **No env files or private notes in git**, and no strings that look like live keys.

## Running the same checks locally

```bash
npm run lint
npm run typecheck
npx prettier --check "src/**/*.{ts,tsx}"
npm test
npm run test:e2e   # builds and starts the app and the worker on port 3100
```

## Settings outside the code

**GitHub** (Settings of the repository):

- Ruleset on `main`: require a pull request, the status checks `CI ok` and `Security ok`, review from Code Owners, linear history; block force pushes and deletion.
- General: allow only "Squash and merge", with the pull request title as the commit message; delete branches after merge.
- Actions: workflow permissions "Read repository contents"; don't let Actions create or approve pull requests; require approval for workflows from outside collaborators.

**Railway** (both services, Settings):

- Source: **Wait for CI** on, so a red `main` is never deployed.
- Web service only: **Pre-deploy command** `npm run db:deploy`, so migrations run once, before the new version starts; **Healthcheck path** `/api/health`. Railway keeps calling it every 30 seconds after the deploy, so it must never query the database: Neon suspends only after 5 minutes without queries, and one `SELECT 1` there bills its compute around the clock. The database check is `/api/health/database`, called once per deploy by the smoke test; never point an uptime monitor at it.
- PR Environments: off. They would copy production's variables into code from any pull request.
