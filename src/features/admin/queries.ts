import "server-only"

import { isAdmin } from "@/features/auth"
import { adminLimits } from "@/shared/config/limits"
import { db, Prisma } from "@/shared/db"

import { activeWithinDays, userStatus } from "./lib/user-status"

// The staff console reads across every user and workspace. This is the
// only code in the app that does: everything else is scoped to a workspace.

const DAY = 24 * 60 * 60 * 1000

/** Overview tab: the numbers for the whole app. */
export async function getOverview(now: Date = new Date()) {
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  )
  const activeSince = new Date(now.getTime() - activeWithinDays * DAY)
  const weekAgo = new Date(now.getTime() - 7 * DAY)
  const exportsThisMonth = { createdAt: { gte: monthStart } }

  const [
    users,
    activeUsers,
    newUsers,
    deactivatedUsers,
    workspaces,
    workspacesWithKey,
    readyClips,
    readyExports,
    failedExports,
    footageBytes,
    exportBytes,
    topGroups,
  ] = await Promise.all([
    db.user.count(),
    db.user.count({
      where: { banned: false, lastActiveAt: { gte: activeSince } },
    }),
    db.user.count({ where: { createdAt: { gte: weekAgo } } }),
    db.user.count({ where: { banned: true } }),
    db.workspace.count(),
    db.workspace.count({
      where: { secrets: { some: { provider: "anthropic" } } },
    }),
    db.footage.count({ where: { status: "READY" } }),
    db.export.count({ where: { ...exportsThisMonth, status: "READY" } }),
    db.export.count({ where: { ...exportsThisMonth, status: "FAILED" } }),
    db.footage.aggregate({ _sum: { sizeBytes: true } }),
    db.export.aggregate({ _sum: { sizeBytes: true } }),
    db.export.groupBy({
      by: ["workspaceId"],
      where: exportsThisMonth,
      _count: { _all: true },
      orderBy: { _count: { workspaceId: "desc" } },
      take: 3,
    }),
  ])

  const names = await db.workspace.findMany({
    where: { id: { in: topGroups.map((group) => group.workspaceId) } },
    select: { id: true, name: true },
  })
  const topWorkspaces = topGroups.map((group) => ({
    id: group.workspaceId,
    name:
      names.find((workspace) => workspace.id === group.workspaceId)?.name ??
      "Deleted workspace",
    exports: group._count._all,
  }))

  return {
    users,
    activeUsers,
    newUsers,
    deactivatedUsers,
    workspaces,
    workspacesWithKey,
    readyClips,
    readyExports,
    failedExports,
    storageBytes:
      (footageBytes._sum.sizeBytes ?? 0) + (exportBytes._sum.sizeBytes ?? 0),
    topWorkspaces,
  }
}

export type Overview = Awaited<ReturnType<typeof getOverview>>

/** Users tab: newest first, searched by name or email, one page at a time. */
export async function listUsers({ q, page }: { q: string; page: number }) {
  const perPage = adminLimits.usersPerPage
  const where: Prisma.UserWhereInput = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
        ],
      }
    : {}

  const [total, rows] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * perPage,
      take: perPage,
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        role: true,
        banned: true,
        lastActiveAt: true,
        createdAt: true,
        // BYOK keys belong to workspaces: one membership in a workspace
        // with a saved key is enough to say this user has AI.
        memberships: {
          where: { workspace: { secrets: { some: {} } } },
          select: { id: true },
          take: 1,
        },
      },
    }),
  ])

  return {
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / perPage)),
    users: rows.map(({ memberships, ...user }) => ({
      ...user,
      hasAiKey: memberships.length > 0,
      isAdmin: isAdmin(user),
      status: userStatus(user),
    })),
  }
}

export type AdminUserRow = Awaited<
  ReturnType<typeof listUsers>
>["users"][number]

const auditLogSelect = {
  id: true,
  createdAt: true,
  action: true,
  actorName: true,
  message: true,
} satisfies Prisma.AuditLogSelect

/** Logs tab: the newest entries. */
export async function listAuditLog(limit: number = adminLimits.auditLogRows) {
  return db.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    select: auditLogSelect,
  })
}

/** The whole log, newest first, for the CSV export. */
export async function listAllAuditLog() {
  return db.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    select: { ...auditLogSelect, actorId: true, targetId: true },
  })
}
