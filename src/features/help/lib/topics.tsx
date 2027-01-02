import {
  ClapperboardIcon,
  FilmIcon,
  HeartHandshakeIcon,
  KeyRoundIcon,
  PaletteIcon,
  RocketIcon,
  Share2Icon,
  UserRoundIcon,
  UsersIcon,
  WandSparklesIcon,
  type LucideIcon,
} from "lucide-react"
import Link from "next/link"

import { clipLimits, userLimits } from "@/shared/config/limits"
import { aiProviderIds, aiProviders } from "@/shared/ai/providers"
import { site } from "@/shared/config/site"

export type HelpTopic = {
  id: string
  title: string
  summary: string
  icon: LucideIcon
  articles: { question: string; answer: React.ReactNode }[]
}

const maxClipMinutes = clipLimits.maxDurationSeconds / 60
const maxClipGb = clipLimits.maxBytes / (1024 * 1024 * 1024)

/** The Help Center, topic by topic, in the order a new user meets them. */
export const helpTopics: HelpTopic[] = [
  {
    id: "getting-started",
    title: "Getting started",
    summary: "Create your account and make your first video.",
    icon: RocketIcon,
    articles: [
      {
        question: "What is LamaLama?",
        answer: (
          <p>
            {site.name} is a free, open-source video editor that runs in your
            browser. It turns a plain screen recording of your app into a
            polished product video: camera moves on a 3D stage, text, motion
            graphics and transitions. You record or upload your app, the AI can
            direct a first cut, you polish it, then you export an MP4 or share a
            link.
          </p>
        ),
      },
      {
        question: "How do I sign up?",
        answer: (
          <p>
            Go to <Link href="/sign-up">Sign up</Link> and continue with Google,
            GitHub or your email. With email we send you a magic link: open it
            and you&apos;re in, no password to remember. Every account gets a
            personal workspace right away.
          </p>
        ),
      },
      {
        question: "Does it cost anything?",
        answer: (
          <p>
            No. {site.name} is free. The AI features run on your own key, so the
            service it comes from bills you directly for what the AI uses (see{" "}
            <a href="#ai-key">Your AI key</a>). Every manual tool works without
            a key.
          </p>
        ),
      },
      {
        question: "What's the fastest way to my first video?",
        answer: (
          <ol>
            <li>
              Create a <strong>brand kit</strong> with your colours, fonts and
              logo.
            </li>
            <li>
              Open <strong>Footage</strong> in the sidebar and record your
              screen or upload a recording.
            </li>
            <li>
              Open the clip, press <strong>Direct with AI</strong> or set the
              camera, cuts and text yourself.
            </li>
            <li>
              In <strong>Videos</strong>, press <strong>New video</strong>, add
              your clips and press <strong>Export</strong>.
            </li>
          </ol>
        ),
      },
    ],
  },
  {
    id: "brand-kits",
    title: "Brand kits",
    summary: "Colours, fonts and logo that every video uses.",
    icon: PaletteIcon,
    articles: [
      {
        question: "What is a brand kit?",
        answer: (
          <p>
            A brand kit holds your product&apos;s colours, fonts and logo. Text
            and motion graphics in your videos use them, so every video looks
            like your brand without picking colours each time. A brand kit is
            also the folder for the footage of that product.
          </p>
        ),
      },
      {
        question: "Can LamaLama draft a kit from my website?",
        answer: (
          <p>
            Yes. Paste your website&apos;s address and press{" "}
            <strong>Create from website</strong>: the AI reads the page and
            drafts the colours, fonts and logo. Review the draft and change
            anything before you save. This needs an AI key in the workspace, and
            each workspace can draft up to 20 kits a day. You can always build a
            kit by hand instead.
          </p>
        ),
      },
    ],
  },
  {
    id: "footage",
    title: "Recording and uploading",
    summary: "Get your app's footage into LamaLama.",
    icon: FilmIcon,
    articles: [
      {
        question: "How do I record my screen?",
        answer: (
          <p>
            Open <strong>Footage</strong> in the sidebar and start a recording.
            If you have more than one brand kit, pick the one the clip belongs
            to. Your browser asks which screen, window or tab to share. Stop
            when you&apos;re done, check the recording and upload it. Recording
            needs a desktop browser.
          </p>
        ),
      },
      {
        question: "Can I talk while I record?",
        answer: (
          <p>
            Yes. Before you start, pick your <strong>Microphone</strong> and
            allow it when your browser asks: it says which one is in use, and
            the bar moves when it hears you. Plug in a headset and it switches
            to it, unless you picked another one. Your voice becomes part of the
            clip, in the editor and in the export. The parts where you talk are
            never treated as still, even if nothing moves on screen. What your
            computer plays isn&apos;t recorded.
          </p>
        ),
      },
      {
        question: "Can I show my face?",
        answer: (
          <p>
            Yes. Turn on the <strong>Camera</strong> before you start. It&apos;s
            recorded next to your screen, not into it, so in the editor&apos;s{" "}
            <strong>Webcam</strong> tab you can still choose its corner, size
            and shape, or hide it for part of the video. It stays in place while
            the shot zooms in, and follows your cuts. If you share your whole
            screen, the preview disappears while you record, or your face would
            be in the video twice.
          </p>
        ),
      },
      {
        question: "Can I pause a recording?",
        answer: (
          <p>
            Yes, with the pause button next to <strong>Mark moment</strong>.
            What happens while it&apos;s paused isn&apos;t recorded, and the
            clip goes on from where you resume.
          </p>
        ),
      },
      {
        question: "Which files can I upload?",
        answer: (
          <p>
            MP4, MOV and WebM videos, up to {maxClipMinutes} minutes and{" "}
            {maxClipGb} GB each. Large files go up in small parts at the same
            time; if your connection drops, only the part that failed is sent
            again. Keep the tab open until the upload finishes: the browser asks
            before you close it.
          </p>
        ),
      },
      {
        question: "What happens after an upload?",
        answer: (
          <p>
            The clip is processed so it plays smoothly in the editor, then
            analysed to find its key moments: where something happens on screen.
            You can keep working while that runs; the clip shows its progress
            and opens when it&apos;s ready. With an AI key, each key moment also
            gets a short description of what&apos;s on screen. Your clip keeps
            its sound, in the editor and in the export.
          </p>
        ),
      },
      {
        question: "Is there a daily limit?",
        answer: (
          <p>
            Each person can start up to {userLimits.clipUploadsPerDay} uploads
            or recordings a day, across all their workspaces. The limit resets
            every day.
          </p>
        ),
      },
    ],
  },
  {
    id: "editor",
    title: "The motion studio",
    summary: "Camera, cuts, text and graphics for each clip.",
    icon: WandSparklesIcon,
    articles: [
      {
        question: "What can I change in a clip?",
        answer: (
          <ul>
            <li>
              <strong>Camera</strong>: shots on a 3D stage that zoom, tilt and
              turn to what matters, timed to the key moments.
            </li>
            <li>
              <strong>Cuts and speed</strong>: split the clip, drop the dull
              parts and speed up the waits.
            </li>
            <li>
              <strong>Text and graphics</strong>: titles, captions and motion
              graphics in your brand&apos;s colours and fonts.
            </li>
            <li>
              <strong>Looks</strong>: layouts, backgrounds and lens effects.
            </li>
          </ul>
        ),
      },
      {
        question: "How do the automatic zooms work?",
        answer: (
          <p>
            In a new recording the camera already goes in where you click: a
            link, a menu, a field you fill in, a dialog. It stays out while you
            scroll. The zooms are in the <strong>Zoom</strong> row of the
            timeline: drag one to move it, drag its edges to change its length,
            or press Delete to remove it. In the <strong>Camera</strong> panel
            you choose how close the camera goes, add your own, or turn them
            off. For a video you uploaded, or a clip from before the zooms, turn
            them on there. They don&apos;t need an AI key.
          </p>
        ),
      },
      {
        question: "Why did it miss a click, or zoom in on the wrong thing?",
        answer: (
          <p>
            Browsers don&apos;t tell a website where you click in another tab,
            so LamaLama follows the cursor in the picture and looks at what
            happens where it stops. A click that changes nothing on screen gets
            no zoom. It works best if you stop for a moment before you click.
            Remove the zooms you don&apos;t want, and add one with{" "}
            <strong>Zoom in at</strong> where it&apos;s missing.
          </p>
        ),
      },
      {
        question: "What does Direct with AI do?",
        answer: (
          <p>
            <strong>Direct with AI</strong> looks at the clip&apos;s key moments
            and directs a first cut for you: camera moves, cuts and text. Then
            change anything you like. On a single moment,{" "}
            <strong>Let AI choose</strong> picks a graphic that fits it. Both
            need an AI key in the workspace.
          </p>
        ),
      },
      {
        question: "Can I undo a change?",
        answer: (
          <p>
            Yes, with {"⌘Z / Ctrl+Z"} and redo with {"⇧⌘Z / Ctrl+Y"}. Changes
            save on their own as you go.
          </p>
        ),
      },
      {
        question: "How do I add subtitles?",
        answer: (
          <>
            <p>
              Open a clip, choose the <strong>Subtitles</strong> tab and press{" "}
              <strong>Generate subtitles</strong>. We send the clip&apos;s sound
              to the service whose key you added, and a minute later what you
              say is on the video, each word lit up in your brand&apos;s colour
              as it&apos;s spoken. It runs on your own key, usually for a few
              cents, and only when you ask.
            </p>
            <ul>
              <li>
                Pick one of three looks, the colour of the word being said,
                where they go and how big they are. They keep clear of your
                webcam.
              </li>
              <li>
                Click a line to fix it, or empty it to take it away. If it keeps
                getting a name wrong, <strong>Change a word everywhere</strong>{" "}
                fixes them all.
              </li>
              <li>
                They follow your cuts and speed changes, in the export too.
                Download them as SRT or VTT for YouTube and LinkedIn.
              </li>
            </ul>
          </>
        ),
      },
      {
        question: "Which keyboard shortcuts are there?",
        answer: (
          <>
            <ul>
              <li>
                <kbd>Space</kbd>: play or pause. <kbd>J</kbd> / <kbd>K</kbd> /{" "}
                <kbd>L</kbd>: backwards, pause, forwards (press again to go
                faster).
              </li>
              <li>
                <kbd>,</kbd> / <kbd>.</kbd>: one frame back or forward.{" "}
                <kbd>←</kbd> / <kbd>→</kbd>: move the playhead 0.1 s (with
                Shift, 1 s).
              </li>
              <li>
                <kbd>S</kbd>: split the footage at the playhead.{" "}
                <kbd>Delete</kbd>: remove the selected text or graphic.
              </li>
              <li>
                <kbd>F</kbd>: full-screen preview (<kbd>Esc</kbd> to leave).
              </li>
            </ul>
            <p>
              Press <kbd>?</kbd> in the editor to see them all.
            </p>
          </>
        ),
      },
    ],
  },
  {
    id: "videos",
    title: "Videos",
    summary: "Join clips into one video.",
    icon: ClapperboardIcon,
    articles: [
      {
        question: "How do I make a video from several clips?",
        answer: (
          <p>
            In <strong>Videos</strong>, press <strong>New video</strong>, then{" "}
            <strong>Add clips</strong> and pick them from your footage. Put them
            in order and choose the transition between each pair. Every clip
            keeps the camera, cuts and text you gave it in the studio.
          </p>
        ),
      },
      {
        question: "What if the same video is open in two tabs?",
        answer: (
          <p>
            Saves are versioned. If the video changed in another tab or by a
            teammate, {site.name} tells you instead of overwriting their work,
            and you choose which version to keep.
          </p>
        ),
      },
    ],
  },
  {
    id: "export-share",
    title: "Export and share",
    summary: "Download an MP4 or send a link.",
    icon: Share2Icon,
    articles: [
      {
        question: "Which formats can I export?",
        answer: (
          <p>
            MP4 in three shapes: <strong>16:9</strong> for websites and YouTube,{" "}
            <strong>9:16</strong> for Reels, Shorts and TikTok, and{" "}
            <strong>1:1</strong> for social feeds. Press <strong>Export</strong>
            , pick the shape and keep working: the video renders on our servers
            and we email you when it&apos;s ready to download (turn that off in{" "}
            <strong>Settings → Emails</strong>). Each person can start up to{" "}
            {userLimits.exportsPerDay} exports a day.
          </p>
        ),
      },
      {
        question: "How do share links work?",
        answer: (
          <p>
            A <strong>Share link</strong> publishes the video on a public page
            that anyone with the link can watch, no account needed. Search
            engines don&apos;t index it. You can revoke the link at any time,
            and the page stops working right away.
          </p>
        ),
      },
    ],
  },
  {
    id: "teams",
    title: "Workspaces and teams",
    summary: "Work on videos with your teammates.",
    icon: UsersIcon,
    articles: [
      {
        question: "What is a workspace?",
        answer: (
          <p>
            A workspace holds brand kits, footage, videos and an AI key. You
            start with a personal one; create shared workspaces for your team
            and switch between them from the sidebar. Each person can create up
            to {userLimits.workspacesPerDay} workspaces a day.
          </p>
        ),
      },
      {
        question: "How do I invite someone?",
        answer: (
          <p>
            In <strong>Settings → Workspace</strong>, enter their email and
            choose what they can do. They get an email with a link to join;
            people without an account create one on the way. Each person can
            send up to {userLimits.invitesPerDay} invitations a day.
          </p>
        ),
      },
      {
        question: "What can each role do?",
        answer: (
          <ul>
            <li>
              <strong>Owner</strong>: everything, including deleting the
              workspace. Each workspace has one.
            </li>
            <li>
              <strong>Admin</strong>: everything else, including members, the AI
              keys and the workspace name.
            </li>
            <li>
              <strong>Editor</strong>: brand kits, footage, videos, AI and
              exports.
            </li>
            <li>
              <strong>Viewer</strong>: can look, can&apos;t change anything.
            </li>
            <li>
              <strong>Custom</strong>: pick each permission yourself, from
              uploading footage to managing members.
            </li>
          </ul>
        ),
      },
    ],
  },
  {
    id: "ai-key",
    title: "Your AI key",
    summary: "Turn on the AI features with a key from the service you like.",
    icon: KeyRoundIcon,
    articles: [
      {
        question: "Why do I need my own key?",
        answer: (
          <p>
            {site.name} is free because the AI runs on your own account with an
            AI service: you pay only for what you use, and nobody else spends
            your budget. Without a key, the AI features stay off and everything
            else works.
          </p>
        ),
      },
      {
        question: "How do I add it?",
        answer: (
          <p>
            Create a key with the service you like, then paste it in{" "}
            <strong>Settings → AI keys</strong>. We work out whose it is, check
            it with them and store it encrypted (AES-256-GCM). The key belongs
            to the workspace, so every member with the Use AI permission can run
            the AI features on it.
          </p>
        ),
      },
      {
        question: "Which service should I choose?",
        answer: (
          <>
            <p>
              Any of these runs all the AI features, for about the same price:
            </p>
            <ul>
              {aiProviderIds.map((id) => (
                <li key={id}>
                  <a
                    href={aiProviders[id].keysUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {aiProviders[id].name}
                  </a>
                </li>
              ))}
            </ul>
            <p>
              Subtitles need a service that can transcribe audio. Google Gemini
              and OpenRouter say when each word is spoken; with OpenAI we work
              it out from your pauses, so it&apos;s slightly less precise.
              Anthropic can&apos;t transcribe: add a second key for subtitles
              and keep using it for the rest.
            </p>
          </>
        ),
      },
      {
        question: "Can I add more than one key?",
        answer: (
          <p>
            Yes, one for each service. The one marked{" "}
            <strong>Runs your AI editing</strong> does the work: pick another
            with <strong>Use for AI editing</strong>. Subtitles use that key
            too, or your first one that can transcribe.
          </p>
        ),
      },
      {
        question: "Which features use the key?",
        answer: (
          <ul>
            <li>Drafting a brand kit from a website: up to 20 a day.</li>
            <li>Describing the key moments of a clip: up to 300 a day.</li>
            <li>Direct with AI: up to 40 a day.</li>
            <li>Let AI choose a graphic: up to 100 a day.</li>
            <li>Subtitles: up to 50 clips a day.</li>
          </ul>
        ),
      },
    ],
  },
  {
    id: "account",
    title: "Your account",
    summary: "Profile, mascot, and deleting your account.",
    icon: UserRoundIcon,
    articles: [
      {
        question: "How do I change my name or photo?",
        answer: (
          <p>
            Open <strong>Settings → Profile</strong> from the user menu at the
            bottom of the sidebar. There you can also pick your llama mascot:
            Director, DJ, Artist, Explorer, Coder, Astronaut or Rockstar.
          </p>
        ),
      },
      {
        question: "Where am I signed in?",
        answer: (
          <p>
            <strong>Settings → Devices</strong> lists every browser signed in to
            your account. Sign out the ones you don&apos;t use or don&apos;t
            recognise; they lose access within 5 minutes.
          </p>
        ),
      },
      {
        question: "How do I delete my account?",
        answer: (
          <p>
            In <strong>Settings → Profile</strong>, press{" "}
            <strong>Delete account</strong> and type your email to confirm. For
            your safety you must have signed in within the last 15 minutes: if
            it&apos;s been longer, sign out and back in first. It can&apos;t be
            undone: your personal workspace and every workspace you own are
            deleted, with their brand kits, footage and videos, for everyone in
            them. See the <Link href="/privacy">Privacy Policy</Link> for what
            we keep and for how long.
          </p>
        ),
      },
      {
        question: "What is Make it rain?",
        answer: (
          <p>
            Llamageddon. Press <strong>Make it rain</strong> next to the logo,
            or in the header of the app, and find out.
          </p>
        ),
      },
    ],
  },
  {
    id: "open-source",
    title: "Open source and support",
    summary: "The code, running your own copy, and helping the project.",
    icon: HeartHandshakeIcon,
    articles: [
      {
        question: "Is LamaLama open source?",
        answer: (
          <p>
            Yes. The code is on{" "}
            <a href={site.repo} target="_blank" rel="noreferrer">
              GitHub
            </a>{" "}
            under the GNU Affero General Public License v3.0 (AGPL-3.0): you can
            read it, run it, change it and share it. If you run a changed copy
            for other people, the licence asks you to share your changes with
            them too. The name, logo and llamas stay ours, so a public copy
            needs its own brand.
          </p>
        ),
      },
      {
        question: "Can I run my own copy?",
        answer: (
          <p>
            Yes. You need Node.js, a PostgreSQL database and an S3-compatible
            bucket: the{" "}
            <a
              href={`${site.repo}#self-hosting`}
              target="_blank"
              rel="noreferrer"
            >
              README
            </a>{" "}
            explains the setup step by step. Video rendering uses Remotion,
            which is free for individuals and companies of up to 3 people;
            larger companies need a Remotion company licence.
          </p>
        ),
      },
      {
        question: "How can I support LamaLama?",
        answer: (
          <ul>
            <li>
              Become a sponsor on{" "}
              <a href={site.sponsor} target="_blank" rel="noreferrer">
                GitHub Sponsors
              </a>
              : it pays for servers and keeps the service free.
            </li>
            <li>
              Star the{" "}
              <a href={site.repo} target="_blank" rel="noreferrer">
                repository
              </a>{" "}
              and share {site.name} with someone who needs product videos.
            </li>
            <li>
              Report bugs, suggest features or send a fix: start from the
              contributing guide in the repository.
            </li>
          </ul>
        ),
      },
      {
        question: "Where do I report a bug or a security problem?",
        answer: (
          <p>
            Bugs and ideas go to the{" "}
            <a href={`${site.repo}/issues`} target="_blank" rel="noreferrer">
              issues on GitHub
            </a>
            . Security problems never go in public: report them privately from
            the repository&apos;s Security tab, or write to{" "}
            <a href="mailto:security@lamalama.video">security@lamalama.video</a>
            .
          </p>
        ),
      },
    ],
  },
]
