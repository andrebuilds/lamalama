<div align="center">

<a href="https://lamalama.video">
  <img src="public/logo-512.png" alt="LamaLama logo: two llamas facing a play button" width="160" height="160">
</a>

# LamaLama

**Your product, in videos that show it off.**

A free, in-browser video editor for product videos. Record or upload your app,
let the AI direct the first cut, polish it in a real editor, then export an MP4 or share a link.

[Website](https://lamalama.video)

[![CI](https://github.com/andrebuilds/lamalama/actions/workflows/ci.yml/badge.svg)](https://github.com/andrebuilds/lamalama/actions/workflows/ci.yml)

> **Proprietary software.** This repository is private and confidential. See [LICENSE](LICENSE).

<br>

<a href="https://lamalama.video">
  <img src="public/Screenshot-prodotto.png" alt="LamaLama home page: Record your screen. Ship a video that sells." width="900">
</a>

</div>

---

## Why LamaLama?

Founders need polished product videos all the time: launches, feature announcements, walkthroughs, social clips. Screen recorders capture the raw footage, but turning it into something that looks _directed_ takes an editor's skills and hours in heavyweight desktop tools.

LamaLama does the directing for you, right in the browser.

| Pain                            | LamaLama's answer                                                                                                          |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Raw screen recordings look flat | A 3D stage with a camera that moves to what matters, plus cuts, speed, transitions, text, motion graphics and lens effects |
| Editing takes skill and time    | AI analyses the footage, finds the key moments and directs a first cut                                                     |
| Desktop editors are heavy       | Everything runs in the browser and saves as you go                                                                         |
| Getting the video out           | Export an MP4 in every shape (16:9, 9:16, 1:1, 4:5) or share a link anyone can watch                                       |

## Features

- **Brand kits** — colours, fonts and logo, drafted automatically from your website.
- **Footage** — record your screen in the browser or upload recordings; analysis finds the key moments.
- **Motion studio** — camera moves, cuts, speed, transitions, text, motion graphics, layouts, lens looks, an AI director and a full-screen preview.
- **Videos** — join clips in order with transitions; versioned saves keep two open tabs from overwriting each other.
- **Export and share** — render MP4s in every aspect ratio, or publish a revocable public share link.
- **Workspaces and teams** — invite teammates by email as Admin, Editor or Viewer, or pick exactly what each member can do.
- **Bring your own AI key** — each workspace adds its own Anthropic API key, encrypted at rest; AI features stay off until there is one.
- **Profile** — a photo, your own llama mascot, and account deletion.
- **Sign in** with Google, GitHub or an email magic link.

### One more thing: Llamageddon

<div align="center">
  <img src="public/gif-prodotto.gif" alt="Llamageddon: a herd of llamas raining down the LamaLama dashboard" width="720">
</div>

Press **Make it rain** in the dashboard header, or next to the logo on any public page. You're welcome.

## Tech stack

| Concern         | Choice                                                                                                          |
| --------------- | --------------------------------------------------------------------------------------------------------------- |
| Framework       | [Next.js 16](https://nextjs.org) (App Router, Server Components, Server Actions), React 19, TypeScript (strict) |
| Database        | PostgreSQL ([Neon](https://neon.tech) recommended) + [Prisma 7](https://www.prisma.io)                          |
| Auth            | [Better Auth](https://www.better-auth.com)                                                                      |
| UI              | [Tailwind CSS 4](https://tailwindcss.com) + [shadcn/ui](https://ui.shadcn.com)                                  |
| Video           | [Remotion](https://www.remotion.dev) for composition, preview and rendering; ffmpeg for processing              |
| AI              | [Vercel AI SDK](https://ai-sdk.dev) (Anthropic by default, provider-agnostic)                                   |
| Background jobs | [pg-boss](https://github.com/timgit/pg-boss) queue in Postgres, run by our own worker                           |
| Storage         | Any S3-compatible bucket (Neon Object Storage by default)                                                       |
| Email           | [Resend](https://resend.com) + React Email                                                                      |
| Testing         | Vitest, Playwright, axe                                                                                         |

## Getting started

### Prerequisites

- **Node.js 22** or newer, and npm
- A **PostgreSQL** database (17 recommended). [Neon](https://neon.tech) is what the project is built on; any Postgres works.
- An **S3-compatible bucket**. Neon Object Storage is the default; for local development a [SeaweedFS](https://github.com/seaweedfs/seaweedfs) or MinIO container works too.
- An API key for **Resend** (email), plus **Google** and **GitHub** OAuth apps for sign-in.
- An **encryption key** for saved API keys: `openssl rand -hex 32`.

AI runs on each workspace's own Anthropic key, added in the app under **Settings → API key**. A key in `.env` is optional, for development and CI only (see `AI_KEY_SOURCE` below).

ffmpeg and ffprobe are installed from npm; Remotion downloads its headless Chrome on first render. Nothing else to install by hand.

### 1. Clone and install

```bash
git clone https://github.com/andrebuilds/lamalama.git   # private: needs access
cd lamalama
npm install                  # also generates the Prisma client
cp .env.example .env         # then fill it in, see "Configuration" below
```

### 2. Database and storage

**With Neon (recommended)** — the database and the bucket branch together:

```bash
npm i -g neon && neon login  # Neon CLI, once per machine
neon link --project-id <your-project-id> --no-env-pull -y
neon checkout dev --create   # a dev branch; applies neon.ts (the private `media` bucket)
                             # and writes DATABASE_URL*, AWS_* into .env
npm run storage:cors         # once per branch: lets browsers upload to the bucket
```

Browsers upload clips straight to the bucket in 16 MiB parts (signed multipart PUTs, a few at once, each retried on its own), so the bucket's CORS must allow `PUT` from the app's origin. Files stay private behind signed URLs. Where a store refuses CORS writes, the command only checks the existing rules.

**With your own Postgres and S3** — set `DATABASE_URL`, `DATABASE_URL_UNPOOLED` and the `AWS_*` variables in `.env` yourself, then:

```bash
npm run storage:cors -- --create-bucket
```

### 3. Migrate and run

```bash
npm run db:deploy            # apply migrations
npm run dev                  # app + background worker on http://localhost:3000
```

Footage processing, AI analysis and exports run in the **worker**. `npm run dev` starts it alongside the app; with `npm run dev:web` alone, jobs wait in the queue.

## Configuration

Every variable is listed in [`.env.example`](.env.example) and validated at startup by [`src/shared/config/env-schema.ts`](src/shared/config/env-schema.ts) — a missing or malformed value fails fast with its name.

| Variable                                                                             | Purpose                                                                                                                                    |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`                                                                       | Pooled Postgres connection for the app                                                                                                     |
| `DATABASE_URL_UNPOOLED`                                                              | Direct connection for migrations and the job worker                                                                                        |
| `BETTER_AUTH_SECRET`                                                                 | At least 32 characters: `openssl rand -base64 32`                                                                                          |
| `BETTER_AUTH_URL`                                                                    | The app's base URL, e.g. `http://localhost:3000`                                                                                           |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`                                          | Google OAuth                                                                                                                               |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`                                          | GitHub OAuth                                                                                                                               |
| `RESEND_API_KEY` / `EMAIL_FROM`                                                      | Magic-link emails, e.g. `LamaLama <hello@yourdomain.com>`                                                                                  |
| `AI_TEXT_PROVIDER` / `AI_TEXT_MODEL`                                                 | AI provider and model id                                                                                                                   |
| `ANTHROPIC_API_KEY` / `AI_KEY_SOURCE`                                                | Optional fallback key for development and CI. Used only with `AI_KEY_SOURCE=env`; the default `byok` counts only keys saved in a workspace |
| `APP_ENCRYPTION_KEY`                                                                 | 64 hex characters that encrypt workspace API keys at rest: `openssl rand -hex 32`. Keep it safe: changing it makes saved keys unreadable   |
| `AI_VISION`                                                                          | `on` (default) or `off` to skip AI descriptions of key moments                                                                             |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_ENDPOINT_URL_S3` / `AWS_REGION` | S3-compatible storage                                                                                                                      |
| `REMOTION_LICENSE_KEY`                                                               | Optional, see [Remotion licence](#remotion-licence)                                                                                        |
| `NEXT_PUBLIC_APP_URL`                                                                | Public URL of the app                                                                                                                      |

App-wide safety limits (clip size and length, daily AI and export budgets, per-user daily caps) live in [`src/shared/config/limits.ts`](src/shared/config/limits.ts).

## Scripts

| Command                               | What it does                                                                                                                                   |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                         | Dev server and job worker together (worker restarts on change)                                                                                 |
| `npm run dev:web`                     | Dev server only (queued jobs wait until a worker runs)                                                                                         |
| `npm run worker`                      | Start the job worker alone                                                                                                                     |
| `npm run build` / `npm start`         | Production build / serve it                                                                                                                    |
| `npm run lint`                        | ESLint, including slice-boundary rules                                                                                                         |
| `npm run typecheck`                   | TypeScript, no emit                                                                                                                            |
| `npm run format`                      | Prettier                                                                                                                                       |
| `npm test`                            | Vitest unit tests; database tests run when `DATABASE_URL` is set                                                                               |
| `npm run test:watch`                  | Vitest in watch mode                                                                                                                           |
| `npm run test:e2e`                    | Playwright on desktop and 375px mobile (first run: `npx playwright install chromium`)                                                          |
| `npm run db:migrate -- --name <name>` | Create and apply a migration, then regenerate the Prisma client                                                                                |
| `npm run db:deploy`                   | Apply existing migrations                                                                                                                      |
| `npm run db:generate`                 | Regenerate the Prisma client                                                                                                                   |
| `npm run db:studio`                   | Browse the database                                                                                                                            |
| `npm run storage:cors`                | Let browsers upload to the bucket: sets its CORS, or checks it where the store refuses. `-- --create-bucket` for a local S3 server             |

## Project structure

LamaLama is organised **by feature (vertical slices)**, not by layer.

```
src/
├── app/        # thin routes only: read params, check auth, render features
├── features/   # one folder per slice (auth, account, workspaces, ai-keys, brand-kits, footage, projects, exports, legal)
│               # other code imports a slice only through its index.ts
├── remotion/   # video compositions, shared by the editor preview and the renderer
├── worker/     # the background job worker (pg-boss + ffmpeg + Remotion)
└── shared/     # feature-agnostic: ui, config, db, ai, storage, jobs, render, styles…
prisma/         # schema.prisma + migrations
tests/e2e/      # Playwright tests
```

The architecture rules, in one minute:

- Code is organised **by feature** (`src/features/<feature>`), not by layer.
- `src/app` holds **thin routes only**: read params, check auth, render feature components.
- Other code imports a feature **only through its `index.ts`** (or its browser-safe `client.ts`, or its UI-free `server.ts` from code the job worker loads). ESLint enforces this.
- `src/shared` is feature-agnostic and must never import from `src/features`.
- Business rules live in `service.ts`; server actions stay thin: validate → authorise → call the service → revalidate.
- Every server action and route that touches workspace data starts with `requireWorkspaceAccess("<permission>")` and scopes its queries by the returned workspace id. Pages read `actions` from `getCurrentWorkspace()` and hide what the user can't do with `can(actions, "<permission>")`. Permissions live in `src/features/workspaces/lib/permissions.ts`.
- Validate every input at the boundary with Zod.
- No secrets, limits or provider names hardcoded in feature code: limits live in `src/shared/config/limits.ts`, providers behind adapters in `src/shared`.

Add shadcn components with `npx shadcn@latest add <name>` — they land in `src/shared/ui`.

## Testing

- **Unit and integration** (`npm test`): services, schemas, actions and the real magic-link flow. Tests that need a database run against `DATABASE_URL`.
- **End to end** (`npm run test:e2e`): pages, signed-in flows, accessibility (axe, WCAG 2.2 A/AA) and keyboard use. Signed-in tests create a throwaway user and delete it afterwards; they skip when `DATABASE_URL_UNPOOLED` isn't set.
- **CI** (GitHub Actions): lint, types, formatting, unit and build on every push and pull request, against a fresh `postgres:17` container and a local SeaweedFS S3 server. No external accounts needed. End-to-end tests run locally only.

### Database migrations from a non-interactive shell

`db:migrate` needs an interactive terminal when Prisma shows a warning. Otherwise, generate and apply the SQL yourself:

```bash
dir=prisma/migrations/$(date -u +%Y%m%d%H%M%S)_<name> && mkdir -p "$dir"
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script > "$dir/migration.sql"
# review migration.sql, then:
npx prisma migrate deploy && npx prisma generate
```

## Deployment

LamaLama runs as two Node processes:

1. **The web app** — `npm run build && npm start`.
2. **The worker** — `npm run worker`. It runs ffmpeg and headless Chrome for renders, so give it a machine with a few GB of RAM.

Both read the same environment variables, including the same `APP_ENCRYPTION_KEY`. Run `npm run db:deploy` on each release.

The worker sleeps while the queue is empty so Neon can scale to zero, and the app wakes it with a `POST /wake` after queueing a job. Point the app's `WORKER_WAKE_URL` at the worker's `WORKER_PORT` (default 8787) on the private network, e.g. `http://<worker-service>.railway.internal:8787/wake`, and don't expose that port publicly.

## Remotion licence

Video rendering uses [Remotion](https://www.remotion.dev), which has its **own licence**: it is free for individuals and companies of up to 3 people; larger companies need a [company licence](https://www.remotion.dev/license) (set `REMOTION_LICENSE_KEY`). Check it still applies as the team grows.

## Security

Security reports go to **security@lamalama.video** — see [SECURITY.md](SECURITY.md).

## License

Proprietary. © 2026 Andrea D'Ambrosio. All rights reserved. See [LICENSE](LICENSE).
