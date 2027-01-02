# Changelog

All notable changes to LamaLama are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Subtitles, in the clip editor's new Subtitles tab. "Generate subtitles" queues a job (`footage.transcribe`) that finds where people speak, sends only that, in pieces of a minute or less cut in the pauses, to the service whose key the workspace added, and stores each word with its time in `footage.transcript` (new nullable columns `transcript`, `transcriptStatus`, `transcriptError` and `transcriptAskedAt`). Google Gemini and OpenRouter give the words' times; OpenAI gives the text and the times are worked out from the pauses (`features/footage/lib/speech.ts`). The main key is used if its service can transcribe, otherwise the first that can. A refused request isn't tried again, so nobody pays twice; at most 50 clips a day per workspace.
- The words light up as they're spoken, in the brand's colour or any other, in three looks (`remotion/components/SubtitleLayer.tsx`), with position and size, clear of the webcam. They follow cuts and speed in the preview, in exports and in videos of several clips. Lines can be corrected, removed or changed everywhere at once, with undo; corrections and look are in `presentation.subtitles` (optional, so existing clips and export fingerprints don't change). SRT and VTT downloads.
- AI keys from OpenAI, Google Gemini and OpenRouter, besides Anthropic. LamaLama recognises whose a key is, checks it with them and says what it unlocks. A workspace can have one key for each service, and choose which one runs the AI features (`workspaces.aiProvider`). Providers and models: `src/shared/ai/providers.ts`.
- When an AI account is out of credit, the message says so.
- A menu on the llama, by right click, long press or the keyboard, with a hint when you come near. It gets a ball to chase and kick (you can throw it too), dances, jumps and naps, and has a wardrobe: three hats, two pairs of glasses, a scarf, a bow tie and the blanket, in any combination. Each item is its own sprite sheet, downloaded when it's put on. New `src/shared/ui/context-menu.tsx`.
- The llama is chubbier and woolly, with a tuft on its forehead and pink cheeks.
- "Play with our llama", next to "Make it rain" in the site and app headers: a 3D llama falls in, walks about on the footer or the bottom of the window, grazes, can be petted and picked up, and goes home when told. Pre-rendered sprite sheets (`public/llama`, 2.4 MB, downloaded on the click), a pure state machine (`src/app/_components/llama/brain.ts`), and the Blender sources in `art/llama`. Links and buttons behind it keep working. It moves with reduced motion too, since it only comes when called.
- Emails when an export finishes or fails, to whoever started it (`exports.requestedById`), sent by the worker. On by default, off in the new Settings → Emails page (`users.exportEmails`). At most 10 a day per person and 40 a day for everybody, so sign-in links keep their share of Resend's daily quota. Their link, `/exports/<id>`, opens the clip or video with the export dialog showing and switches to its workspace.
- An email confirming an account's deletion.
- Newsletter signup (table `newsletter_subscribers`): a switch in Settings → Emails, an unticked checkbox on the welcome page, and a form on the public changelog page that asks for confirmation by email. The link in that email opens a page with a button, because mail scanners open every link. The form answers the same for addresses already on the list, and sends at most 2 emails a day per address and 20 in total. Requests nobody confirms are deleted after 7 days, people who leave after 30. Privacy Policy updated.
- Newsletters: a changelog entry with a `newsletter` id goes out by itself, once, when the worker starts after the deploy (never an entry older than a week). Sent as a Resend broadcast, which has its own quota; needs a Resend API key with full access. The new Admin → Newsletter tab shows the email, who got it (asked to Resend when the page is opened, no polling), sends or tries again only for who it missed, sends a test to yourself, and lists the subscribers with a button to remove them. Tables `newsletters`, `newsletter_sends`, `newsletter_recipients`.
- The worker can send React emails: it renders them in a short-lived child process (`src/worker/render-email.tsx`), because react-dom doesn't render to HTML under the worker's `react-server` condition.

- Voice in screen recordings: a microphone picker in the recorder, off by default and remembered in the browser, with a level bar before and during the take. The voice goes through Web Audio into the recorded file, so unplugging the microphone leaves silence instead of ending the recording. `Permissions-Policy` now allows the microphone on our own pages. Help Center, Privacy Policy and Cookie Policy updated.
- Webcam in screen recordings: a camera picker with a preview, off by default. The camera is a file of its own (`camera.mp4`, a 540 px square; new nullable columns `cameraOriginalKey`, `cameraSizeBytes`, `cameraKey` and `cameraDurationMs` on `footage`), drawn over the stage in the preview and in exports. The editor's new Webcam tab sets corner, size, shape, mirroring, shrinking with the zoom and hidden stretches (`presentation.webcam`, optional, so existing clips and export fingerprints don't change). A camera that is blocked, unplugged, not uploaded or unreadable never loses the recording.
- Automatic zooms on clicks. The analysis job follows the cursor in the picture (`lib/cursor-track.ts`) and works out the clicks from what happens where it stops: a new page, a menu, a dialog, a field being filled in (`lib/zoom-finder.ts`), because a website can't read the cursor or the clicks of another tab. What lights up under the cursor, scrolling, pages still loading and things that close don't count. The camera leaves before the click, takes its time to go in and as long to come back, starting as softly as it lands (a new `glide` move in `shared/motion`), and goes straight to its place. On for new recordings; for uploads and older clips they're one click away in the editor's Camera panel. A Zoom row on the timeline moves, resizes and removes them, and the panel sets their strength, level and place. Stored in `footage.autoZooms` (a new nullable column) and `presentation.zooms` (optional, so existing clips and export fingerprints don't change). No AI key needed.
- Pause and resume while recording. Marks and the cursor track leave the pause out, as the files do.
- The recorder names the microphone and camera in use, and refreshes the list when a device is plugged in or out; "Default" follows the computer until the recording starts.
- Settings → Devices: where you're signed in, with a button to sign out each other device or all of them. A signed-out device can keep its cached session for up to 5 minutes.

### Changed

- A line separates Admin from the other sidebar items.
- The stage plays and exports at 60 frames a second instead of 30, so slow camera moves don't look like steps; exports longer than a minute stay at 30, because twice the frames take twice as long. Text and graphics are timed in beats of 1/30 s (`remotion/components/beats.ts`), so they keep their speed at any frame rate.
- Zooms move more slowly (1.5 to 2.8 seconds, by distance) and leave earlier. While one is on, a shot changes only the angle, in the same move; the Shot panel says so.
- What Remotion renders is bundled when the worker's image is built (`REMOTION_BUNDLE_DIR`) instead of at every export, which on a fresh server could leave the first one at 0% for two minutes. The worker logs where each render's time went.
- An export that hasn't drawn a frame yet says "Getting ready" instead of showing 0%.
- Settings tabs show only their labels on phones, so the four of them fit.

### Fixed

- The previews of clips and projects play the camera's moves even when the system asks for less motion (Windows with its animations off): they cut from shot to shot, so zooms looked broken while the export was fine. A switch next to the player, shown only then, brings the cuts back.
- A one-frame flash of motion blur as a zoom starts: aiming the camera while it isn't zoomed in counted as a fast pan.
- A shot that pushes in during an automatic zoom no longer starts a second move on top of it: the camera jerked to full speed and never came back out.
- Stretches where someone talks over a screen that doesn't move no longer count as still, so "Direct with AI" and "Still stretches" don't cut or speed up the voice. Clips analysed before this keep their old result.
- Clips keep their sound: it was dropped on upload and again on export. The editor's preview and exports play it, faded over transitions. Clips uploaded before this have to be uploaded again.
- Exports of real videos ran the worker out of memory and failed. A render now uses at most 2 browser tabs, a 512 MB cache of decoded frames and 4 encoder threads, instead of defaults that grow with the host's CPUs and memory.
- Exports are tagged with the standard HD colours (BT.709); the colour matrix was left out, which players had to guess.
- An export of a video nobody named is called after the product ("Acme video"), not "Untitled video".
- Admin → Newsletter waits 5 minutes after a send before asking Resend who got it. Asked right away, Resend answered "nobody" and repeated it for 15 minutes, so delivered emails stayed "On its way".

### Security

- `ws` 8.23.4 (an override, as Remotion pins 8.23.0) and `minimatch` 11.0.31, for denial-of-service advisories. Remotion only uses `ws` to talk to its own browser on the worker.
- A failed export no longer writes the clips' signed storage links to the logs.
- Fixes for the open code-scanning alerts: values from requests are cleaned before they reach a log line (`logValue`: no line breaks, at most 200 characters), and the admin switches name their database field explicitly instead of looking it up by key. CodeQL flagged both; the inputs were already validated, so neither was exploitable.
- The Python tools of the workflows (actionlint, PyYAML) are installed by hash from `.github/requirements`, which Dependabot keeps up to date.
- Deleting the account needs a sign-in from the last 15 minutes (typing the email on screen proved nothing to someone at an unlocked computer). Better Auth's own sensitive endpoints use the same 15 minutes.
- Staff (admin) accounts can't sign in with an email link any more, only with Google or GitHub, which have two-step verification; a magic-link request for them sends a note instead. Staff sessions last 12 hours instead of 7 days.
- No account is created from a sign-in whose email the provider didn't verify (GitHub allows unverified addresses).
- Profile photos and brand kit logos (uploaded or fetched from the kit's website) are re-encoded to WebP with sharp before storage: metadata such as the GPS position of phone photos is dropped, hidden bytes go away, images over 4096 × 4096 pixels are refused and stored ones are at most 512 px (photos) or 1024 px (logos). Each upload is limited to 10 an hour per user.
- The worker purges expired data every 6 hours: anti-abuse counters (ours and Better Auth's, which hold IP addresses) 2 days after their last use, expired sessions and expired sign-in links. The Privacy Policy states these periods.
- `Cross-Origin-Opener-Policy: same-origin` on every page; the post-deploy smoke test checks it.
- Privacy Policy (updated 20 December 2026): retention of sessions, sign-in links and counters; staff sign-in with two-step verification; photo and logo re-encoding.

### Changed

- Dependencies updated (Dependabot pull requests #49, #50 and #51 in one go): Remotion 4.0.551, Better Auth 1.7.32, AI SDK, AWS SDK 3.1197, Resend 6.51.2, `@neon/config` 1.20.1. Dependabot had split the Remotion packages between two groups again, so neither pull request could pass; they're now left out of the other groups by name (`.github/dependabot.yml`).
- Dependencies updated (Dependabot pull requests #35, #36 and #37 in one go): Better Auth 1.7.31, Base UI 1.10, AWS SDK 3.1194, `@neon/config` 1.18.1 and, for the workflows, PyYAML 6.0.5 (CVE-2026-142207).
- Dependencies updated (Dependabot pull requests #15 and #28 to #31 in one go): Next.js 16.5.3, Remotion 4.0.550 (all Remotion packages together: separate pull requests left two versions installed and broke the build), AI SDK, pg-boss, Resend, vitest 4.1.12, CodeQL action 4.39.7. `mysql2` is pinned to 3.27 and `postcss-selector-parser` updated, for their advisories.
- The Security check's `npm audit` step reads `.github/audit-allowlist.json`: a high or critical advisory with no fix can be accepted there, with the reason and an expiry date. The two `domutils` advisories are listed until 31 March 2027 (it only turns our own email templates into text).
- `semver` is pinned to the patched releases (6.3.2 and 7.8.6) through npm overrides. Dependabot could not update it, and its failed run on `main` made Railway skip the deploy.
- Dependencies updated (the Dependabot pull requests #12 to #22 in one go). `@aws-sdk/lib-storage` is now a direct dependency, because the upload library needs it at build time.

### Fixed

- `/api/health` no longer queries the database. Railway calls it every 30 seconds after a deploy too, which kept Neon from suspending and billed its compute around the clock. The database check moved to `/api/health/database`, which only the post-deploy smoke test calls.
- Screen readers and voice control: the GitHub star button and the moment buttons now say what they show (the accessible name includes the visible text).
- The home page fits the screen again without scrolling: the open-source line under the call to action is gone (the footer and the Help Center already link the repository and GitHub Sponsors).

## [0.2.0] - 2026-12-13

### Added

- `/api/health` answers 200 when the app reaches its database (503 otherwise), for the host's healthcheck and the post-deploy smoke test.
- A CI/CD pipeline (see `docs/ci-cd.md`): one required `CI ok` check with end-to-end tests on desktop and mobile, migration checks, a `Security ok` check (CodeQL, gitleaks, npm audit, dependency review), automatic GitHub releases from this file, and a smoke test of the live site after every deploy.
- Privacy Policy, Terms of Service and Cookie Policy pages (`/privacy`, `/terms`, `/cookies`), written for the GDPR and the EU Digital Services Act, linked from the footer, the sign-in and sign-up pages and the sitemap.
- A cookie notice with a cookie-eating llama. LamaLama sets only technical cookies, so it informs and doesn't ask for consent.
- `www.` redirects to the app's own domain.
- Admin console at `/admin` for staff (users with role `ADMIN` or listed in `ADMIN_USER_IDS`): app-wide numbers; a searchable user list where accounts can be deactivated and reactivated; adding a user by name and email; switches to close sign-ups (invited people still get in) and to turn on maintenance mode; and an audit log of every admin action with CSV export. Non-admins don't see it and are sent to the dashboard.
- Public Help Center (`/help`) with a scroll-spy topic menu, and a public Changelog (`/changelog`), both under a new Resources menu in the site header and in the sitemap.
- Llamageddon on the public pages too: "Make it rain" sits right after the logo in the site header.

### Changed

- **LamaLama is open source again, now under the GNU AGPL-3.0** (`AGPL-3.0-only`). From 25 October to 12 December 2026 new code was proprietary and the repository private; that code is now released under the AGPL-3.0 too. Code published under the MIT License before 25 October, including v0.1.0, stays MIT for copies obtained then.
- New `TRADEMARKS.md`: the name, logo and llama illustrations are not covered by the code licence; public forks use their own brand.
- Restored the contribution guide, the Code of Conduct, issue and pull request templates and the GitHub star counter. Contributions need a DCO sign-off (`git commit -s`), and AI-assisted contributions must be disclosed and reviewed by their author.
- GitHub Sponsors: a Sponsor link in the site footer, the app header, the README and `.github/FUNDING.yml`, plus a new Help Center topic, "Open source and support".
- `NEXT_PUBLIC_SOURCE_URL` sets the "source code" link, so a public fork can point it at the code it runs, as the AGPL-3.0 asks.
- The site, emails, `llms.txt`, Terms of Service and Privacy Policy describe the code as open source again.
- The footer's author avatar loads through the app's image optimizer, so visitors' browsers no longer contact GitHub.
- Daily limits per user, across all their workspaces, on new workspaces, invitations, clip uploads and exports (`userLimits` in `src/shared/config/limits.ts`).

### Fixed

- Text on primary buttons and badges, and muted text on grey fills, now meet WCAG AA contrast (4.5:1); `contrast.test.ts` checks the theme's hex tokens too.

### Security

- Updated dependencies with critical and high security advisories: Next.js 16.5.1 (remote code execution in the image optimizer and `use cache`), better-auth 1.7.30 (sign-in as another user through OAuth state), Remotion 4.0.549, zod 4.6.7, undici and Prisma 7.10.1, plus overrides for vulnerable copies deeper in the tree.
- sharp 0.35.5, with the fix for the image optimizer SSRF and cache poisoning advisories.
- A GitHub sign-in links to an existing account only when GitHub has verified the email.
- Sign-in links are limited per email address as well as per IP, and saving an AI key is limited per user.
- Better Auth's raw `update-user` endpoint is off: the profile form is the only way to change your name.
- HSTS and a `frame-ancestors` Content-Security-Policy; the app's own cookies are `Secure` on HTTPS.
- Public share pages no longer use the clip's poster as preview image: it came from the raw recording, before blur and cuts.
- ffmpeg reads uploads only as local MP4, MOV or WebM files.
- AES-GCM decryption checks the full 16-byte auth tag.

## [0.1.0] - 2026-10-09

### Added

- First open-source release of LamaLama under the MIT License.
- Sign in with Google, GitHub or an email magic link; a personal workspace per user.
- Brand kits: colours, fonts and logo, drafted from a website.
- Footage: in-browser screen recording and uploads, processing and AI analysis of key moments.
- Motion studio: camera moves, cuts, speed, transitions, text, motion graphics, layouts, lens looks, AI director and full-screen preview.
- Videos: clips joined in order with transitions, with versioned saves.
- MP4 export in 16:9, 9:16, 1:1 and 4:5, and revocable public share links.
- Shared workspaces: invitations by email, Owner, Admin, Editor and Viewer roles, and custom per-member permissions.
- Bring your own key: each workspace saves its own Anthropic API key, encrypted at rest (AES-256-GCM).
- Profile settings: photo upload, a llama mascot shown in the user menu, and account deletion.
- Search-ready site: sitemap, robots.txt, structured data and `llms.txt`.
- Llamageddon: press "Make it rain" in the dashboard header.

[Unreleased]: https://github.com/andrebuilds/lamalama/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/andrebuilds/lamalama/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/andrebuilds/lamalama/releases/tag/v0.1.0
