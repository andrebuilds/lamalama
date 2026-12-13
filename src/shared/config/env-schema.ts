import { z } from "zod"

/**
 * Server environment. Add a variable here in the slice that first uses it,
 * and mirror it in .env.example.
 */
const envSchema = z.object({
  // Neon pooled connection for app traffic.
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  // Direct connection: Prisma migrations and the pg-boss job queue (it takes
  // advisory locks, which PgBouncer's transaction mode doesn't keep).
  DATABASE_URL_UNPOOLED: z.url({ protocol: /^postgres(ql)?$/ }),

  BETTER_AUTH_SECRET: z
    .string()
    .min(
      32,
      "Must be at least 32 characters. Generate one with: openssl rand -base64 32"
    ),
  BETTER_AUTH_URL: z.url(),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  GITHUB_CLIENT_ID: z.string().min(1),
  GITHUB_CLIENT_SECRET: z.string().min(1),

  RESEND_API_KEY: z.string().startsWith("re_"),
  EMAIL_FROM: z.string().min(1),

  // AI text through the Vercel AI SDK registry (src/shared/ai). Add a
  // provider here and in the registry together, with its own key below.
  AI_TEXT_PROVIDER: z.enum(["anthropic"]),
  AI_TEXT_MODEL: z.string().min(1),
  // BYOK: users bring their own key per workspace. This one is an optional
  // fallback for development and CI only; production should not set it.
  ANTHROPIC_API_KEY: z.string().startsWith("sk-ant-").optional(),
  // "byok" (default) ignores ANTHROPIC_API_KEY, so a local key doesn't hide
  // the no-key experience; "env" uses it as the fallback (CI, AI dev work).
  AI_KEY_SOURCE: z.enum(["byok", "env"]).default("byok"),
  // Encrypts workspace API keys at rest (AES-256-GCM).
  APP_ENCRYPTION_KEY: z
    .string()
    .regex(
      /^[0-9a-f]{64}$/i,
      "Must be 64 hex characters (32 bytes). Generate one with: openssl rand -hex 32"
    ),
  // "off" skips AI vision in the worker (describing key moments). Tests and
  // CI turn it off; unit tests cover it with a mock model.
  AI_VISION: z.enum(["on", "off"]).default("on"),

  // Neon Object Storage for the linked branch. Written by `neon env pull`.
  AWS_ACCESS_KEY_ID: z.string().min(1),
  AWS_SECRET_ACCESS_KEY: z.string().min(1),
  AWS_ENDPOINT_URL_S3: z.url(),
  AWS_REGION: z.string().min(1),

  // Remotion company licence key for renders (M5 exports). Optional: not
  // needed for individuals and small teams (see remotion.dev/license).
  REMOTION_LICENSE_KEY: z.string().min(1).optional(),

  // The worker sleeps while the queue is empty, so Neon can scale to zero.
  // It listens on WORKER_PORT; the app POSTs to WORKER_WAKE_URL after
  // queueing a job (on Railway: http://<worker>.railway.internal:8787/wake).
  WORKER_PORT: z.coerce.number().int().positive().default(8787),
  WORKER_WAKE_URL: z.url().default("http://localhost:8787/wake"),

  // Staff with access to /admin, besides users with role ADMIN in the
  // database. Comma-separated user ids.
  ADMIN_USER_IDS: z
    .string()
    .optional()
    .transform((value) =>
      (value ?? "")
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean)
    ),

  NEXT_PUBLIC_APP_URL: z.url(),
  // Where the running code's source is published (AGPL-3.0, section 13).
  // Forks that run a public instance point it at their own repository.
  NEXT_PUBLIC_SOURCE_URL: z.url().optional(),
})

export type Env = z.infer<typeof envSchema>

/** Parses env vars, listing every problem by name (never by value). */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const parsed = envSchema.safeParse(source)
  if (parsed.success) return parsed.data

  const problems = parsed.error.issues
    .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
    .join("\n")
  throw new Error(
    `Invalid environment variables:\n${problems}\nSee .env.example for the full list.`
  )
}
