import { z } from "zod"

/** The public form on the changelog page. */
export const requestSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "Enter a valid email address.")
    .pipe(z.email("Enter a valid email address.")),
  /** Hidden from people; bots fill it in. */
  website: z.string().optional(),
})

/** A signed-in user's own choice, and where they made it. */
export const choiceSchema = z.object({
  subscribed: z.boolean(),
  source: z.enum(["settings", "welcome"]),
})

export const tokenSchema = z.string().regex(/^[\w-]{43}$/)
