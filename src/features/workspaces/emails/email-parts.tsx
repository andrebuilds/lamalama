import type { MemberRole } from "@/shared/db"

export { EmailHeader, styles } from "@/shared/email/parts"

export const roleText: Record<MemberRole, string> = {
  OWNER: "an owner",
  ADMIN: "an admin",
  EDITOR: "an editor",
  VIEWER: "a viewer",
  CUSTOM: "a member",
}
