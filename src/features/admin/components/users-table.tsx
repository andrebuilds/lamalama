import { Avatar, AvatarFallback, AvatarImage } from "@/shared/ui/avatar"
import { Badge } from "@/shared/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table"

import { formatDate } from "../lib/format"
import { userStatusLabels, type UserStatus } from "../lib/user-status"
import type { AdminUserRow } from "../queries"
import { UserRowActions } from "./user-row-actions"

const statusVariants = {
  deactivated: "destructive",
  active: "secondary",
  inactive: "outline",
} as const satisfies Record<UserStatus, string>

function initials(name: string, email: string) {
  return (name.trim() || email)
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("")
}

/** Users tab: one page of users, newest first. */
export function UsersTable({
  users,
  currentUserId,
}: {
  users: AdminUserRow[]
  currentUserId: string
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>User</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>AI key</TableHead>
          <TableHead>Last active</TableHead>
          <TableHead>Joined</TableHead>
          <TableHead>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.map((user) => (
          <TableRow key={user.id}>
            <TableCell>
              <div className="flex items-center gap-3">
                <Avatar>
                  {user.image && <AvatarImage src={user.image} alt="" />}
                  <AvatarFallback>
                    {initials(user.name, user.email)}
                  </AvatarFallback>
                </Avatar>
                <div className="grid min-w-0 leading-tight">
                  <span className="flex items-center gap-1.5 truncate font-medium">
                    {user.name || user.email}
                    {user.id === currentUserId && (
                      <span className="text-muted-foreground">(you)</span>
                    )}
                    {user.isAdmin && <Badge>Admin</Badge>}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {user.email}
                  </span>
                </div>
              </div>
            </TableCell>
            <TableCell>
              <Badge variant={statusVariants[user.status]}>
                {userStatusLabels[user.status]}
              </Badge>
            </TableCell>
            <TableCell className="text-muted-foreground">
              {user.hasAiKey ? "Yes" : "No"}
            </TableCell>
            <TableCell className="text-muted-foreground">
              {user.lastActiveAt ? formatDate(user.lastActiveAt) : "Never"}
            </TableCell>
            <TableCell className="text-muted-foreground">
              {formatDate(user.createdAt)}
            </TableCell>
            <TableCell className="text-right">
              {/* Admins can't be deactivated, so they get no actions. */}
              {!user.isAdmin && (
                <UserRowActions
                  userId={user.id}
                  name={user.name || user.email}
                  deactivated={user.status === "deactivated"}
                />
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
