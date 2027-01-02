// Data only: the job worker reads it too, and can't load React components.

export type ReleaseIcon =
  | "book-open"
  | "captions"
  | "cloud-rain"
  | "paw-print"
  | "cloud-upload"
  | "cookie"
  | "key-round"
  | "mail-check"
  | "mic"
  | "webcam"
  | "zoom"
  | "rocket"
  | "scale"
  | "shield-check"
  | "users"
  | "volume"

export type ChangeType = "new" | "improved" | "fixed"

export type Release = {
  /** Short name of the release, shown as a badge. */
  version: string
  /** ISO date (YYYY-MM-DD), for <time> and sorting. */
  date: string
  title: string
  description: string
  /** A key of releaseIcons (components/release-icons.ts). */
  icon: ReleaseIcon
  /**
   * Set it to send this entry as a newsletter, once: any short name never
   * used before ("sound"). The worker sends it when it starts after the
   * deploy; /admin/newsletter shows how it went. Never change it later.
   */
  newsletter?: string
  changes: { type: ChangeType; text: string }[]
}

/** Newest first. Written for users: what changed for them, not how. */
export const releases: Release[] = [
  {
    version: "Subtitles",
    date: "2027-01-02",
    title: "Your words, on the video",
    description:
      "Most people watch with the sound off. Now they can read what you say.",
    icon: "captions",
    changes: [
      {
        type: "new",
        text: "Generate subtitles from your voice, in the clip's new Subtitles tab. Each word lights up in your brand's colour as you say it.",
      },
      {
        type: "new",
        text: "Three looks, any colour, any size, in three places. They keep clear of your webcam, and follow your cuts and speed changes.",
      },
      {
        type: "new",
        text: "Fix a line by clicking it, or a name it keeps getting wrong in every line at once.",
      },
      {
        type: "new",
        text: "Download them as SRT or VTT, for YouTube and LinkedIn.",
      },
      {
        type: "new",
        text: "They run on your own key, only when you ask: Google Gemini, OpenRouter or OpenAI. Anthropic can't transcribe audio.",
      },
    ],
  },
  {
    version: "AI keys",
    date: "2027-01-01",
    title: "Bring the AI you like",
    description:
      "LamaLama's AI used to run on Anthropic only. Now you choose the service.",
    icon: "key-round",
    changes: [
      {
        type: "new",
        text: "Use a key from Anthropic, OpenAI, Google Gemini or OpenRouter. Paste it, and we recognise whose it is.",
      },
      {
        type: "new",
        text: "See what each key unlocks before you save it.",
      },
      {
        type: "new",
        text: "Add more than one key, and pick which one runs your AI editing.",
      },
      {
        type: "improved",
        text: "When your AI account runs out of credit, the message tells you, instead of asking you to try again.",
      },
    ],
  },
  {
    version: "Wardrobe",
    date: "2027-01-01",
    title: "Dress up the llama",
    description:
      "Our llama got fluffier over the holidays. It also got presents: clothes, and a ball.",
    icon: "paw-print",
    changes: [
      {
        type: "new",
        text: "Right-click the llama, or press and hold it on your phone, to see everything it can do. It tells you when you come near.",
      },
      {
        type: "new",
        text: "Dress it up with hats, glasses, a scarf or a bow tie, in any combination. Out of ideas? Press Surprise me.",
      },
      {
        type: "new",
        text: "Give it a ball: it runs after it and kicks it back. You can pick the ball up and throw it.",
      },
      {
        type: "new",
        text: "It dances, jumps for joy and takes naps.",
      },
      {
        type: "improved",
        text: "A softer, rounder llama, with a thick woolly coat and pink cheeks.",
      },
    ],
  },
  {
    version: "Llama",
    date: "2026-12-31",
    title: "Play with our llama",
    description:
      "Our llama has come to life, in 3D, and it would like some attention.",
    icon: "paw-print",
    changes: [
      {
        type: "new",
        text: "Press Play with our llama at the top of any page, or in the app: it drops in from above, walks around, and stops to eat the grass.",
      },
      {
        type: "new",
        text: "Stroke it for a cuddle, or pick it up and put it somewhere else. Send the llama home when you need to get back to work.",
      },
    ],
  },
  {
    version: "Smooth",
    date: "2026-12-31",
    title: "Smoother camera moves",
    description:
      "Zooms ease in and out instead of jumping, and exports tell you when they're getting ready.",
    icon: "zoom",
    changes: [
      {
        type: "improved",
        text: "Zooms take their time: they start softly, land softly and come back the same way.",
      },
      {
        type: "improved",
        text: "Movement is twice as fluid, at 60 frames a second, in the editor and in exports of up to a minute. Longer videos export at 30, so you don't wait too long.",
      },
      {
        type: "fixed",
        text: "With your computer's animations turned off, the preview jumped between shots instead of moving. It now plays the movement you'll export; a button next to the player turns it off if you prefer.",
      },
      {
        type: "fixed",
        text: "The picture no longer blurs for an instant just as a zoom starts.",
      },
      {
        type: "fixed",
        text: "A shot placed inside a zoom made the camera jerk and stay close. Now the zoom decides how close it goes, and the shot changes the angle.",
      },
      {
        type: "improved",
        text: "An export that's just starting says it's getting ready, instead of sitting at 0%.",
      },
    ],
  },
  {
    version: "Zooms",
    date: "2026-12-29",
    title: "The camera follows your clicks",
    description:
      "Record your screen and the video already zooms in where you click, then glides back out. No editing, and no AI key needed.",
    icon: "zoom",
    changes: [
      {
        type: "new",
        text: "New recordings open with their zooms in place: on the link you click, the menu you open, the field you fill in. The camera stays out while you scroll.",
      },
      {
        type: "new",
        text: "Zooms have their own row on the timeline. Drag one to move it or make it longer, press Delete to remove it, or add your own.",
      },
      {
        type: "new",
        text: "Choose how close the camera goes in the Camera panel: soft, medium or strong for all of them, or each one by itself.",
      },
      {
        type: "improved",
        text: "Clips you already have, and videos you upload, stay as they are. Turn the zooms on from the Camera panel when you want them.",
      },
    ],
  },
  {
    version: "Webcam",
    date: "2026-12-27",
    title: "Show your face",
    description:
      "Record your camera together with your screen. Your face sits in a corner of the video, and you can still move it, resize it or hide it afterwards.",
    icon: "webcam",
    changes: [
      {
        type: "new",
        text: "Turn on the camera before you record. The new Webcam tab in the editor sets its corner, size and shape, and hides it for as long as you like.",
      },
      {
        type: "new",
        text: "Your face stays put while the shot zooms in, gets smaller to leave room, and follows your cuts and speed changes.",
      },
      {
        type: "new",
        text: "Pause a recording and pick it up where you left off.",
      },
      {
        type: "improved",
        text: "The recorder says which microphone it's using, and switches to your headset when you plug it in.",
      },
    ],
  },
  {
    version: "Voice",
    date: "2026-12-27",
    title: "Talk while you record",
    description:
      "Turn on your microphone and explain your app as you show it. Your voice stays in the clip and in the exported video.",
    icon: "mic",
    changes: [
      {
        type: "new",
        text: "Pick a microphone before you record. A bar shows it hears you, before and during the recording.",
      },
      {
        type: "new",
        text: "Settings → Devices lists where you're signed in, and signs out the ones you don't use.",
      },
      {
        type: "improved",
        text: "The parts where someone talks no longer count as still, so Direct with AI doesn't cut or speed up your words.",
      },
    ],
  },
  {
    version: "Sound",
    newsletter: "sound",
    date: "2026-12-26",
    title: "Your videos have their sound",
    description:
      "What you say in a clip is now in the editor and in the exported video.",
    icon: "volume",
    changes: [
      {
        type: "new",
        text: "Clips you upload keep their sound, in the preview and in the export. It fades when one clip turns into the next.",
      },
      {
        type: "improved",
        text: "Clips uploaded before today were saved without sound: upload them again to hear them.",
      },
      {
        type: "improved",
        text: "A video you haven't named downloads with your product's name instead of \"Untitled video\".",
      },
      {
        type: "fixed",
        text: "Exports of longer videos no longer stop halfway.",
      },
    ],
  },
  {
    version: "Emails",
    date: "2026-12-26",
    title: "We tell you when your video is ready",
    description:
      "Start an export, close the tab and get on with your day: an email arrives when it's done.",
    icon: "mail-check",
    changes: [
      {
        type: "new",
        text: "An email when a video you exported is ready. Its button opens the video with the download right there, in the right workspace.",
      },
      {
        type: "new",
        text: "If an export fails, the email says why. You can turn both off in Settings → Emails.",
      },
      {
        type: "new",
        text: "Deleting your account now sends a confirmation of what was deleted.",
      },
      {
        type: "new",
        text: "A newsletter with what's new, only if you ask for it: on this page or in Settings → Emails.",
      },
    ],
  },
  {
    version: "Security",
    date: "2026-12-18",
    title: "Safer accounts",
    description:
      "A round of security work on accounts, following our updated security checklist.",
    icon: "shield-check",
    changes: [
      {
        type: "improved",
        text: "Deleting your account now needs a sign-in from the last 15 minutes, so nobody at an unlocked computer can do it.",
      },
      {
        type: "improved",
        text: "GitHub sign-ups need an email address GitHub has verified.",
      },
      {
        type: "improved",
        text: "Profile photos and logos are re-saved without their hidden details, such as the place a phone photo was taken.",
      },
      {
        type: "improved",
        text: "Expired sessions, sign-in links and anti-abuse counters are now deleted automatically. The Privacy Policy says for how long each is kept.",
      },
    ],
  },
  {
    version: "Open source",
    date: "2026-12-13",
    title: "LamaLama is open source again",
    description:
      "The code behind LamaLama is public again, under the GNU AGPL-3.0. The service on lamalama.video stays free, and nothing changes in how you make your videos.",
    icon: "scale",
    changes: [
      {
        type: "improved",
        text: "LamaLama's source code is back on GitHub under the GNU AGPL-3.0: you can read it, run your own copy and contribute.",
      },
      {
        type: "improved",
        text: "Anyone who runs a modified LamaLama for others has to share their changes, so improvements come back to everyone.",
      },
      {
        type: "improved",
        text: "The site, emails, Terms of Service and Privacy Policy describe the code as open source again.",
      },
      {
        type: "new",
        text: "Support LamaLama on GitHub Sponsors: a Sponsor button sits in the footer and in the app header, next to the GitHub stars.",
      },
      {
        type: "new",
        text: "A new Help Center topic, Open source and support: the licence, running your own copy, sponsoring and where to report bugs.",
      },
    ],
  },
  {
    version: "Resources",
    date: "2026-10-30",
    title: "A Help Center and this Changelog",
    description:
      "Answers to how LamaLama works, and a record of everything that ships, both one click away from the top of the site.",
    icon: "book-open",
    changes: [
      {
        type: "new",
        text: "Help Center at /help: guides for recording, the motion studio, videos, exports, teams and your AI key, with a topic menu that follows you as you read.",
      },
      {
        type: "new",
        text: "This Changelog at /changelog, with every new feature, improvement and fix.",
      },
      {
        type: "new",
        text: "A Resources menu in the site header opens both pages.",
      },
      {
        type: "improved",
        text: "Llamageddon is no longer for members only: press Make it rain next to the logo on any public page.",
      },
    ],
  },
  {
    version: "Upload update",
    date: "2026-10-28",
    title: "Big clips upload reliably",
    description:
      "Long recordings go up in small parts at the same time, and a dropped connection no longer means starting over.",
    icon: "cloud-upload",
    changes: [
      {
        type: "improved",
        text: "Clips upload in 16 MB parts, four at a time, straight from your browser to storage, so large files go up faster.",
      },
      {
        type: "improved",
        text: "If a part fails or stalls, only that part is sent again, once your connection is back. The rest of the upload keeps going.",
      },
      {
        type: "improved",
        text: "The browser asks before you close the tab in the middle of an upload.",
      },
      {
        type: "fixed",
        text: 'Clips over 100 MB failed with "The upload was interrupted". They now upload up to the full 1 GB limit.',
      },
      {
        type: "fixed",
        text: "Processing and exports could wait in the queue long before starting. They now start as soon as you ask.",
      },
    ],
  },
  {
    version: "Platform update",
    date: "2026-10-25",
    title: "LamaLama is now closed source",
    description:
      "The code behind LamaLama is now private. The service on lamalama.video stays free, and nothing changes in how you make your videos.",
    icon: "scale",
    changes: [
      {
        type: "improved",
        text: "LamaLama's source code is no longer public. Making, exporting and sharing videos stays free for everyone.",
      },
      {
        type: "improved",
        text: "The site, emails, Terms of Service and Privacy Policy no longer describe the code as open source.",
      },
    ],
  },
  {
    version: "Security update",
    date: "2026-10-10",
    title: "A safer LamaLama, behind the scenes",
    description:
      "Accounts, sign-in and your files are better protected against abuse, with fair daily limits that keep the service fast for everyone.",
    icon: "shield-check",
    changes: [
      {
        type: "improved",
        text: "Signing in with GitHub links to an existing account only when GitHub has verified your email.",
      },
      {
        type: "improved",
        text: "Sign-in links are limited per email address as well as per network, and saving an AI key is limited per user.",
      },
      {
        type: "improved",
        text: "Daily limits per person, across all their workspaces, on new workspaces, invitations, clip uploads and exports.",
      },
      {
        type: "improved",
        text: "Stronger security headers across the whole site, including protection against clickjacking, and secure cookies on HTTPS.",
      },
      {
        type: "fixed",
        text: "Public share pages no longer use the first frame of the raw recording as preview image, so nothing you blurred or cut can show up there.",
      },
    ],
  },
  {
    version: "Legal",
    date: "2026-10-10",
    title: "Clear policies, and a llama that eats cookies",
    description:
      "Plain-language Terms, Privacy Policy and Cookie Policy, written for the GDPR and the EU Digital Services Act.",
    icon: "cookie",
    changes: [
      {
        type: "new",
        text: "Terms of Service, Privacy Policy and Cookie Policy, linked from the footer and from the sign-in and sign-up pages.",
      },
      {
        type: "new",
        text: "A cookie notice with a cookie-eating llama. LamaLama sets only technical cookies, so the notice informs you and doesn't ask for consent.",
      },
      {
        type: "improved",
        text: "Addresses starting with www. now take you to lamalama.video.",
      },
    ],
  },
  {
    version: "Teams",
    date: "2026-10-09",
    title: "Shared workspaces for your team",
    description:
      "Invite teammates into a workspace and choose exactly what each of them can do.",
    icon: "users",
    changes: [
      {
        type: "new",
        text: "Invite people to a workspace by email. They join from the link in the email, and people without an account create one on the way.",
      },
      {
        type: "new",
        text: "Owner, Admin, Editor and Viewer roles, or custom permissions picked one by one for each member.",
      },
      {
        type: "new",
        text: "Switch between your workspaces from the sidebar; rename, leave or delete them from Settings.",
      },
      {
        type: "new",
        text: "Emails when you're invited, when someone accepts your invitation and when you join a workspace.",
      },
    ],
  },
  {
    version: "Bring your own key",
    date: "2026-10-09",
    title: "Your AI key, encrypted",
    description:
      "Each workspace adds its own Anthropic API key. The AI features turn on with it, and every manual tool works without one.",
    icon: "key-round",
    changes: [
      {
        type: "new",
        text: "Add an Anthropic API key under Settings → API key. It is checked with Anthropic and encrypted at rest.",
      },
      {
        type: "new",
        text: "With a key, the AI finds the key moments in your clips, directs a first cut and drafts brand kits from a website.",
      },
    ],
  },
  {
    version: "Launch",
    date: "2026-10-09",
    title: "LamaLama 0.1: from screen recording to product video",
    description:
      "Record or upload your app, let the AI direct the first cut, polish it in a real editor, then export an MP4 or share a link.",
    icon: "rocket",
    changes: [
      {
        type: "new",
        text: "Sign in with Google, GitHub or an email magic link. Every account gets a personal workspace.",
      },
      {
        type: "new",
        text: "Brand kits with your colours, fonts and logo, drafted automatically from your website.",
      },
      {
        type: "new",
        text: "Record your screen right in the browser or upload a recording; processing and analysis find the key moments.",
      },
      {
        type: "new",
        text: "Motion studio: camera moves on a 3D stage, cuts, speed, transitions, text, motion graphics, layouts, lens looks, an AI director and a full-screen preview.",
      },
      {
        type: "new",
        text: "Videos: join clips in order with transitions. Saves are versioned, so two open tabs can't overwrite each other.",
      },
      {
        type: "new",
        text: "Export an MP4 in 16:9, 9:16, 1:1 or 4:5, or publish a public share link you can revoke at any time.",
      },
      {
        type: "new",
        text: "Profile settings: a photo, your own llama mascot, and account deletion.",
      },
    ],
  },
  {
    version: "Easter egg",
    date: "2026-10-09",
    title: "Llamageddon",
    description:
      "Some days a product video isn't enough. Some days you need llamas.",
    icon: "cloud-rain",
    changes: [
      {
        type: "new",
        text: "Press Make it rain in the dashboard header and a herd of llamas tumbles down your screen for ten seconds.",
      },
    ],
  },
]
