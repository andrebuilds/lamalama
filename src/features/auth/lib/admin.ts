/**
 * Who may open the staff console (/admin): users with role ADMIN in the
 * database, or listed in ADMIN_USER_IDS. Workspace roles don't count.
 * Pure, so tests needn't load the env; queries.ts passes the real list.
 */
export function hasAdminAccess(
  user: { id: string; role?: string | null },
  adminUserIds: readonly string[]
): boolean {
  return user.role === "ADMIN" || adminUserIds.includes(user.id)
}
