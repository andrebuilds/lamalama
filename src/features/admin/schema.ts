import { z } from "zod"

/** Same limit as the profile form (auth/schema.ts). */
const nameMaxLength = 60

/** Add user: always a regular user, with no password (they sign in by link). */
export const createUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter the person’s name.")
    .max(nameMaxLength, `Keep the name under ${nameMaxLength} characters.`),
  email: z
    .email("Enter a valid email address.")
    .max(254)
    .transform((email) => email.toLowerCase()),
})

export const userIdSchema = z.string().min(1).max(100)

/** One switch from the Security tab, saved on its own. */
export const updateSettingSchema = z.object({
  key: z.enum(["signupsOpen", "maintenance"]),
  value: z.boolean(),
})

/** Users tab URL: ?q=search&page=2 */
export const listUsersParamsSchema = z.object({
  q: z.string().trim().max(100).catch(""),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
})
