<div align="center">

<a href="https://lamalama.video">
  <img src="public/logo-512.png" alt="LamaLama logo: two llamas facing a play button" width="160" height="160">
</a>

# LamaLama

**Your product, in videos that show it off.**

The open-source, in-browser editor for product videos.<br>
Record or upload your app, let the AI direct the first cut, polish it in a real editor,<br>
then export an MP4 or share a link. Free, self-hostable, and your AI key stays yours.

[**Try it on lamalama.video**](https://lamalama.video) · [Self-host it](#self-hosting) · [Report a bug](https://github.com/andrebuilds/lamalama/issues/new?template=bug_report.yml) · [Request a feature](https://github.com/andrebuilds/lamalama/issues/new?template=feature_request.yml) · [Contribute](CONTRIBUTING.md) · [Sponsor](https://github.com/sponsors/andrebuilds)

[![CI](https://github.com/andrebuilds/lamalama/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/andrebuilds/lamalama/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/andrebuilds/lamalama/badge)](https://scorecard.dev/viewer/?uri=github.com/andrebuilds/lamalama)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENSE)
[![Release](https://img.shields.io/github/v/release/andrebuilds/lamalama?include_prereleases&sort=semver&cacheSeconds=3600)](https://github.com/andrebuilds/lamalama/releases)
[![Website](https://img.shields.io/website?url=https%3A%2F%2Flamalama.video&label=lamalama.video)](https://lamalama.video)

[![GitHub stars](https://img.shields.io/github/stars/andrebuilds/lamalama?style=flat&logo=github&cacheSeconds=3600)](https://github.com/andrebuilds/lamalama/stargazers)
[![Sponsor](https://img.shields.io/github/sponsors/andrebuilds?label=Sponsor&logo=githubsponsors&color=ea4aaa)](https://github.com/sponsors/andrebuilds)
[![Last commit](https://img.shields.io/github/last-commit/andrebuilds/lamalama)](https://github.com/andrebuilds/lamalama/commits/main)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen)](CONTRIBUTING.md)
[![Contributor Covenant](https://img.shields.io/badge/Contributor%20Covenant-2.1-4baaaa)](CODE_OF_CONDUCT.md)
[![DCO](https://img.shields.io/badge/DCO-sign--off%20required-informational)](CONTRIBUTING.md#developer-certificate-of-origin)
[![WCAG 2.2 AA](https://img.shields.io/badge/a11y-WCAG%202.2%20AA-success)](#testing)

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Remotion](https://img.shields.io/badge/Remotion-4-0B84F3)](https://www.remotion.dev)
[![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)

<br>

<a href="https://lamalama.video">
  <img src="public/Screenshot-prodotto.png" alt="LamaLama home page: Record your screen. Ship a video that sells." width="900">
</a>

</div>

---

<details>
<summary><strong>Table of contents</strong></summary>

- [Why LamaLama?](#why-lamalama)
- [Features](#features)
- [How it works](#how-it-works)
- [Security and privacy](#security-and-privacy)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [Testing](#testing)
- [Self-hosting](#self-hosting)
- [FAQ](#faq)
- [Contributing](#contributing)
- [License](#license)

</details>

## Why LamaLama?

Founders need polished product videos all the time: launches, feature announcements, walkthroughs, social clips. Screen recorders capture the raw footage, but turning it into something that looks _directed_ takes an editor's skills and hours in heavyweight desktop tools.

LamaLama does the directing for you, right in the browser.

| Pain                            | LamaLama's answer                                                                                                          |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Raw screen recordings look flat | A 3D stage with a camera that moves to what matters, plus cuts, speed, transitions, text, motion graphics and lens effects |
| Editing takes skill and time    | AI analyses the footage, finds the key moments and directs a first cut                                                     |
| Desktop editors are heavy       | Everything runs in the browser and saves as you go                                                                         |
| Getting the video out           | Export an MP4 in every shape (16:9, 9:16, 1:1, 4:5) or share a link anyone can watch                                       |
| AI tools lock you in            | Bring your own AI key, run your own copy, read every line of the code                                                      |

## Features

**Make the video**

- **Footage** — record your screen in the browser, with your voice and your webcam in a corner if you like, or upload recordings up to 10 minutes and 1 GB; the worker finds the key moments.
- **Motion studio** — automatic zooms on clicks, camera moves, cuts, speed, transitions, text, motion graphics, layouts, lens looks, an AI director and a full-screen preview.
- **Subtitles** — what you say, on the video, with each word lit up as it's spoken, in your brand's colour or any other. Three looks, corrections line by line or everywhere, SRT and VTT files. Transcribed on your own key (Google Gemini, OpenRouter or OpenAI), only when you ask.
- **Brand kits** — colours, fonts and logo, drafted automatically from your website.
- **Videos** — join clips in order with transitions; versioned saves keep two open tabs from overwriting each other.
- **Export and share** — render MP4s in 16:9, 9:16, 1:1 and 4:5, or publish a revocable public share link.

**Work together**

- **Workspaces and teams** — invite teammates by email as Admin, Editor or Viewer, or pick exactly what each member can do.
- **Bring your own AI key** — each workspace adds a key from Anthropic, OpenAI, Google Gemini or OpenRouter, encrypted at rest. LamaLama recognises whose it is and says what it unlocks; AI features stay off until there is one.
- **Sign in** with Google, GitHub or an email magic link. **Profile** with a photo, your own llama mascot and account deletion.

**Run it**

- **Admin console** (`/admin`) — app-wide numbers, user management, closing sign-ups, maintenance mode and an audit log with CSV export.
- **Help Center and Changelog** — public `/help` and `/changelog` pages, ready to use on your own instance.
- **Search-ready site** — sitemap, robots.txt, structured data and [`llms.txt`](public/llms.txt).

### One more thing: Llamageddon

<div align="center">
  <img src="public/gif-prodotto.gif" alt="Llamageddon: a herd of llamas raining down the LamaLama dashboard" width="720">
</div>

Press **Make it rain** in the dashboard header, or next to the logo on any public page. You're welcome.

Rather have just one? **Play with our llama**, right beside it, calls a fluffy 3D llama that walks around the page, grazes and likes to be petted. Right-click it to give it a ball, ask for a dance or a nap, and dress it up. It's modelled and animated in code: see [art/llama](art/llama/README.md).

## How it works

LamaLama runs as two Node processes sharing one Postgres database and one S3-compatible bucket.

```mermaid
flowchart LR
    B["Browser<br/>editor + Remotion player"] -- "signed multipart PUTs" --> S[("S3 bucket<br/>private media")]
    B -- "server actions" --> A["Web app<br/>Next.js 16"]
    A --> D[("PostgreSQL<br/>data + pg-boss queue")]
    A -- "POST /wake" --> W["Worker<br/>ffmpeg + Remotion renderer"]
    W --> D
    W <--> S
    W -- "workspace key" --> L["AI provider<br/>whose key it is"]
    A -- "workspace key" --> L
```

1. **Upload** — the browser sends clips straight to the bucket in 16 MiB parts, a few at a time, each retried on its own. Files stay private behind signed URLs.
2. **Process** — the app queues a job in Postgres (pg-boss) and wakes the worker, which probes and processes the clip with ffmpeg and asks the AI to describe its key moments.
3. **Edit** — the editor previews the same Remotion compositions the renderer uses, so what you see is what you export.
4. **Export** — the worker renders the MP4 in headless Chrome with Remotion and stores it in the bucket, ready to download or share.

The worker sleeps while the queue is empty, so a serverless database like Neon can scale to zero.

## Security and privacy

- **Your AI key, encrypted** — workspace API keys are encrypted at rest with AES-256-GCM and used only for that workspace.
- **Private media** — clips and exports live in a private bucket, reachable only through short-lived signed URLs. Public share pages never use the raw recording as preview.
- **Abuse limits** — rate limits on sign-in links and key checks, daily per-user and per-workspace caps on uploads, exports, invitations and AI calls ([`limits.ts`](src/shared/config/limits.ts)).
- **Safe outbound requests** — fetching a website for a brand kit goes through an SSRF guard that blocks private and internal addresses.
- **Hardened headers** — HSTS, a `frame-ancestors` Content-Security-Policy and `Secure` cookies on HTTPS.
- **Permissions everywhere** — every server action and route checks the member's workspace permissions before touching data.
- **Supply chain** — CI with a read-only token and actions pinned to commit SHAs, Dependabot, dependency review and [OpenSSF Scorecard](https://scorecard.dev/viewer/?uri=github.com/andrebuilds/lamalama).
- **Only technical cookies** — no analytics, no ads, no tracking. Policies written for the GDPR and the EU Digital Services Act.

Found a vulnerability? Please report it privately, see [SECURITY.md](SECURITY.md).

## Tech stack

| Concern         | Choice                                                                                                          |
| --------------- | --------------------------------------------------------------------------------------------------------------- |
| Framework       | [Next.js 16](https://nextjs.org) (App Router, Server Components, Server Actions), React 19, TypeScript (strict) |
| Database        | PostgreSQL ([Neon](https://neon.tech) recommended) + [Prisma 7](https://www.prisma.io)                          |
| Auth            | [Better Auth](https://www.better-auth.com)                                                                      |
| UI              | [Tailwind CSS 4](https://tailwindcss.com) + [shadcn/ui](https://ui.shadcn.com)                                  |
| Video           | [Remotion](https://www.remotion.dev) for composition, preview and rendering; ffmpeg for processing              |
| AI              | [Vercel AI SDK](https://ai-sdk.dev) (Anthropic, OpenAI, Google Gemini, OpenRouter)                              |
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

AI runs on each workspace's own key, added in the app under **Settings → AI keys**. The providers and the model each one uses are in `src/shared/ai/providers.ts`. A key in `.env` is optional, for development and CI only (see `AI_KEY_SOURCE` below).

ffmpeg and ffprobe are installed from npm; Remotion downloads its headless Chrome on first render. Nothing else to install by hand.

### 1. Clone and install

```bash
git clone https://github.com/andrebuilds/lamalama.git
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

Browsers upload clips straight to the bucket, so its CORS must allow `PUT` from the app's origin. Where a store refuses CORS writes, the command only checks the existing rules.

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

Every variable is listed in [`.env.example`](.env.example) and validated at startup by [`src/shared/config/env-schema.ts`](src/shared/config/env-schema.ts): a missing or malformed value fails fast with its name, never its value.

| Variable                                                                             | Purpose                                                                                                                                    |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`                                                                       | Pooled Postgres connection for the app                                                                                                     |
| `DATABASE_URL_UNPOOLED`                                                              | Direct connection for migrations and the job worker                                                                                        |
| `BETTER_AUTH_SECRET`                                                                 | At least 32 characters: `openssl rand -base64 32`                                                                                          |
| `BETTER_AUTH_URL`                                                                    | The app's base URL, e.g. `http://localhost:3000`                                                                                           |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`                                          | Google OAuth                                                                                                                               |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`                                          | GitHub OAuth                                                                                                                               |
| `RESEND_API_KEY` / `EMAIL_FROM`                                                      | Every email, e.g. `LamaLama <hello@yourdomain.com>`. The newsletter needs a key with full access                                           |
| `AI_TEXT_PROVIDER` / `AI_TEXT_MODEL`                                                 | Replaces the model of one provider (`anthropic`); the others use the one in `providers.ts`                                                 |
| `ANTHROPIC_API_KEY` / `AI_KEY_SOURCE`                                                | Optional fallback key for development and CI. Used only with `AI_KEY_SOURCE=env`; the default `byok` counts only keys saved in a workspace |
| `APP_ENCRYPTION_KEY`                                                                 | 64 hex characters that encrypt workspace API keys at rest: `openssl rand -hex 32`. Keep it safe: changing it makes saved keys unreadable   |
| `AI_VISION`                                                                          | `on` (default) or `off` to skip AI descriptions of key moments                                                                             |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_ENDPOINT_URL_S3` / `AWS_REGION` | S3-compatible storage                                                                                                                      |
| `WORKER_PORT` / `WORKER_WAKE_URL`                                                    | Where the worker listens for wake-ups (default `8787`) and the URL the app calls after queueing a job                                      |
| `ADMIN_USER_IDS`                                                                     | Optional, comma-separated user ids with access to `/admin`, besides users with role `ADMIN`                                                |
| `REMOTION_LICENSE_KEY`                                                               | Optional, see [Remotion licence](#remotion-licence)                                                                                        |
| `NEXT_PUBLIC_APP_URL`                                                                | Public URL of the app                                                                                                                      |
| `NEXT_PUBLIC_SOURCE_URL`                                                             | Optional, the repository of the code your instance runs (see [Running a public instance](#running-a-public-instance))                      |

App-wide safety limits (clip size and length, daily AI and export budgets, per-user daily caps) live in [`src/shared/config/limits.ts`](src/shared/config/limits.ts).

## Scripts

| Command                               | What it does                                                                                                                       |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                         | Dev server and job worker together (worker restarts on change)                                                                     |
| `npm run dev:web`                     | Dev server only (queued jobs wait until a worker runs)                                                                             |
| `npm run worker`                      | Start the job worker alone                                                                                                         |
| `npm run build` / `npm start`         | Production build / serve it                                                                                                        |
| `npm run lint`                        | ESLint, including slice-boundary rules                                                                                             |
| `npm run typecheck`                   | TypeScript, no emit                                                                                                                |
| `npm run format`                      | Prettier                                                                                                                           |
| `npm test`                            | Vitest unit tests; database tests run when `DATABASE_URL` is set                                                                   |
| `npm run test:watch`                  | Vitest in watch mode                                                                                                               |
| `npm run test:e2e`                    | Playwright on desktop and 375px mobile (first run: `npx playwright install chromium`)                                              |
| `npm run db:migrate -- --name <name>` | Create and apply a migration, then regenerate the Prisma client                                                                    |
| `npm run db:deploy`                   | Apply existing migrations                                                                                                          |
| `npm run db:generate`                 | Regenerate the Prisma client                                                                                                       |
| `npm run db:studio`                   | Browse the database                                                                                                                |
| `npm run storage:cors`                | Let browsers upload to the bucket: sets its CORS, or checks it where the store refuses. `-- --create-bucket` for a local S3 server |

## Project structure

LamaLama is organised **by feature (vertical slices)**, not by layer.

```
src/
├── app/        # thin routes only: read params, check auth, render features
├── features/   # one folder per slice: account, admin, ai-keys, auth, brand-kits, changelog,
│               # exports, footage, help, legal, projects, workspaces
│               # other code imports a slice only through its index.ts
├── remotion/   # video compositions, shared by the editor preview and the renderer
├── worker/     # the background job worker (pg-boss + ffmpeg + Remotion)
└── shared/     # feature-agnostic: ui, config, db, ai, storage, jobs, render, net, styles…
prisma/         # schema.prisma + migrations
tests/e2e/      # Playwright tests
```

The architecture rules are summarised in [CONTRIBUTING.md](CONTRIBUTING.md#architecture-in-one-minute). Add shadcn components with `npx shadcn@latest add <name>`: they land in `src/shared/ui`.

## Testing

- **Unit and integration** (`npm test`): services, schemas, actions and the real magic-link flow. Tests that need a database run against `DATABASE_URL`.
- **End to end** (`npm run test:e2e`): pages, signed-in flows, accessibility (axe, WCAG 2.2 A/AA) and keyboard use, on desktop and 375px mobile. Signed-in tests create a throwaway user and delete it afterwards; they skip when `DATABASE_URL_UNPOOLED` isn't set.
- **CI** (GitHub Actions): lint, types, formatting, migrations, unit and database tests and the build on every push and pull request, against a fresh `postgres:17` container and a local SeaweedFS S3 server. No external accounts needed. End-to-end tests run locally only.

<details>
<summary>Database migrations from a non-interactive shell</summary>

`db:migrate` needs an interactive terminal when Prisma shows a warning. Otherwise, generate and apply the SQL yourself:

```bash
dir=prisma/migrations/$(date -u +%Y%m%d%H%M%S)_<name> && mkdir -p "$dir"
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script > "$dir/migration.sql"
# review migration.sql, then:
npx prisma migrate deploy && npx prisma generate
```

</details>

## Self-hosting

LamaLama runs as two Node processes:

1. **The web app** — `npm run build && npm start`.
2. **The worker** — `npm run worker`, or the image in [`Dockerfile.worker`](Dockerfile.worker). It runs ffmpeg and headless Chrome for renders, so give it a machine with a few GB of RAM.

Both read the same environment variables, including the same `APP_ENCRYPTION_KEY`. Run `npm run db:deploy` on each release.

Point the app's `WORKER_WAKE_URL` at the worker's `WORKER_PORT` on the private network, e.g. `http://<worker-service>.railway.internal:8787/wake`, and don't expose that port publicly.

The Privacy Policy, Terms and Cookie Policy (`/privacy`, `/terms`, `/cookies`) describe the hosted service at lamalama.video. If you run a public instance, you are the one responsible for it: rewrite them for your own service, starting from the facts in `src/features/legal/lib/legal.ts` (controller, contact email, cookies, providers).

### Running a public instance

- **Share your source.** The AGPL-3.0 asks anyone who lets people use a modified LamaLama over a network to offer them that modified source. The footer and app header link to the source code: set `NEXT_PUBLIC_SOURCE_URL` to your fork so the link points at the code you actually run.
- **Use your own brand.** The name, logo and llama illustrations are not under the AGPL: a public fork needs its own. See [TRADEMARKS.md](TRADEMARKS.md).
- **Set your own limits.** Daily per-user limits live in `src/shared/config/limits.ts`. Keep them tight on an open sign-up instance, and use the admin console (`/admin`) to close sign-ups or switch on maintenance mode if you see abuse.

### Remotion licence

LamaLama's own code is licensed under the AGPL-3.0, but video rendering uses [Remotion](https://www.remotion.dev), which has its **own licence**: it is free for individuals and companies of up to 3 people; larger companies need a [company licence](https://www.remotion.dev/license) (set `REMOTION_LICENSE_KEY`). Check which applies to you before deploying LamaLama commercially.

## FAQ

<details>
<summary><strong>Is LamaLama really free?</strong></summary>

Yes. The hosted service at [lamalama.video](https://lamalama.video) is free, and the code is open source under the AGPL-3.0. The only thing you pay for is your own AI usage, directly to the service whose key you bring: a typical video costs a few cents. If you want to give something back, [sponsors](https://github.com/sponsors/andrebuilds) keep the service running.

</details>

<details>
<summary><strong>Why do I need my own AI key?</strong></summary>

So nobody sits between you and the model: you choose the account, you see the costs, and you can revoke the key at any time. The key is encrypted at rest and used only for your workspace. Without a key, everything except the AI features still works.

</details>

<details>
<summary><strong>Can I use LamaLama at work or for clients?</strong></summary>

Yes, the videos you make are yours. If you run your own copy for others, the AGPL-3.0 asks you to share any changes you make to the code, and your company may need a [Remotion licence](#remotion-licence) for rendering.

</details>

<details>
<summary><strong>Can I build my own product on top of it?</strong></summary>

You can fork it, change it and run it, as long as you keep it under the AGPL-3.0, share your changes with your users and use your own name and logo ([TRADEMARKS.md](TRADEMARKS.md)).

</details>

## Contributing

Contributions are welcome: bug reports, ideas, docs, tests and code. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first. In short:

- Open an issue before anything bigger than a small fix.
- Sign off every commit (`git commit -s`) under the [Developer Certificate of Origin](CONTRIBUTING.md#developer-certificate-of-origin).
- AI-assisted contributions are welcome when you disclose them and have reviewed every line yourself.

This project follows a [Code of Conduct](CODE_OF_CONDUCT.md). Found a security issue? Please **don't** open a public issue: see [SECURITY.md](SECURITY.md).

<a href="https://github.com/andrebuilds/lamalama/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=andrebuilds/lamalama" alt="Contributors to LamaLama">
</a>

### Support the project

LamaLama is free and open source, built and maintained in spare time. If it saves you time, you can help keep it that way:

- **[Sponsor it on GitHub](https://github.com/sponsors/andrebuilds)**: sponsorships pay for servers and rendering, and keep the hosted service free for everyone.
- **Star the repository** and share it with someone who needs product videos.
- **Send a fix or an idea**: see [Contributing](#contributing).

<a href="https://github.com/sponsors/andrebuilds">
  <img src="https://img.shields.io/badge/Sponsor%20LamaLama-%E2%9D%A4-ea4aaa?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="Sponsor LamaLama on GitHub">
</a>

<a href="https://star-history.com/#andrebuilds/lamalama&Date">
  <img src="https://api.star-history.com/svg?repos=andrebuilds/lamalama&type=Date" alt="Star history of LamaLama" width="600">
</a>

## Author

Created and maintained by **Andrea D'Ambrosio**, [@andrebuilds](https://github.com/andrebuilds) on GitHub and [X](https://x.com/andrebuilds).

## License

LamaLama is free software: you can redistribute it and modify it under the terms of the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only). © 2026 Andrea D'Ambrosio.

- Version 0.1.0 and the code published before 25 October 2026 were released under the MIT License, and copies obtained then remain under it.
- The name, logo and llama illustrations are not covered by the code licence: see [TRADEMARKS.md](TRADEMARKS.md).
- Video rendering depends on Remotion, which has its own licence (see [Remotion licence](#remotion-licence)).

<div align="center">
<br>
<a href="#lamalama">Back to top ↑</a>
</div>
