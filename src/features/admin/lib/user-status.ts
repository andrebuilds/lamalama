export type UserStatus = "deactivated" | "active" | "inactive"

/** "Active" means seen in the app within this many days. */
export const activeWithinDays = 30

/**
 * A user's status on the Users tab. Deactivated wins over everything;
 * otherwise active when last seen within 30 days.
 */
export function userStatus(
  user: { banned: boolean | null; lastActiveAt: Date | null },
  now: Date = new Date()
): UserStatus {
  if (user.banned) return "deactivated"
  if (!user.lastActiveAt) return "inactive"
  const cutoff = now.getTime() - activeWithinDays * 24 * 60 * 60 * 1000
  return user.lastActiveAt.getTime() >= cutoff ? "active" : "inactive"
}

export const userStatusLabels: Record<UserStatus, string> = {
  deactivated: "Deactivated",
  active: "Active",
  inactive: "Inactive",
}
