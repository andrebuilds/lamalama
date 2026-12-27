import "server-only"

import { db } from "@/shared/db"

/**
 * Where someone is signed in, the last one used first. Never their session
 * tokens: whoever has one is signed in.
 */
export const listDevices = (userId: string) =>
  db.session.findMany({
    where: { userId, expiresAt: { gt: new Date() } },
    select: { id: true, userAgent: true, createdAt: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
  })

/** Scoped to the owner: anyone else's id matches nothing. */
export async function signOutDevice(userId: string, sessionId: string) {
  await db.session.deleteMany({ where: { id: sessionId, userId } })
}

export async function signOutOtherDevices(
  userId: string,
  currentSessionId: string
) {
  await db.session.deleteMany({
    where: { userId, id: { not: currentSessionId } },
  })
}
