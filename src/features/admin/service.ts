import "server-only"

import { APIError } from "better-auth/api"

import { auth, isAdmin } from "@/features/auth"
import { updateAppSetting, type AppSettingKey } from "@/shared/app-settings"
import { db } from "@/shared/db"
import { AppError } from "@/shared/lib/errors"

/** Who did it: an admin, or null for the system itself. */
export type Actor = { id: string; name: string } | null

/**
 * Adds an audit log entry. `message` is the sentence shown on the Logs tab,
 * written now so it stays true when names change. Entries are never
 * updated or deleted.
 */
export async function writeAudit(input: {
  action: string
  actor: Actor
  targetId?: string
  message: string
}) {
  await db.auditLog.create({
    data: {
      action: input.action,
      actorId: input.actor?.id ?? null,
      actorName: input.actor?.name ?? "System",
      targetId: input.targetId ?? null,
      message: input.message,
    },
  })
}

/**
 * Add user: a regular user (never an admin) with no password, who signs
 * in by magic link, Google or GitHub with this email. Goes through Better
 * Auth's admin endpoint so the welcome email goes out; it works with
 * sign-ups closed (auth.tsx lets /admin/create-user through). Called
 * without headers: the caller has already checked requireAdmin().
 */
export async function createUserAsAdmin(
  actor: NonNullable<Actor>,
  input: { name: string; email: string }
) {
  const taken = new AppError("CONFLICT", "That email already has an account.", {
    fieldErrors: { email: ["That email already has an account."] },
  })
  if (await db.user.findUnique({ where: { email: input.email } })) throw taken

  let created: { id: string; name: string; email: string }
  try {
    ;({ user: created } = await auth.api.createUser({
      body: { name: input.name, email: input.email },
    }))
  } catch (error) {
    // Lost a race with a sign-up for the same email.
    if (
      error instanceof APIError &&
      error.body?.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
    ) {
      throw taken
    }
    throw error
  }

  await writeAudit({
    action: "user.created",
    actor,
    targetId: created.id,
    message: `${actor.name} added ${created.name} (${created.email}).`,
  })
  return created
}

/**
 * Deactivate: the account can't sign in and is signed out everywhere (its
 * sessions are deleted). Nothing else is touched, so Reactivate restores
 * it as it was. The same writes as Better Auth's ban-user endpoint, which
 * would need the admin's request headers. Admins and yourself are refused.
 */
export async function deactivateUser(
  actor: NonNullable<Actor>,
  userId: string
) {
  const target = await findTarget(userId)
  if (target.id === actor.id) {
    throw new AppError("FORBIDDEN", "You can’t deactivate your own account.")
  }
  if (isAdmin(target)) {
    throw new AppError("FORBIDDEN", "Admins can’t be deactivated.")
  }
  if (target.banned) return

  await db.$transaction([
    db.user.update({
      where: { id: target.id },
      data: { banned: true, banReason: null, banExpires: null },
    }),
    db.session.deleteMany({ where: { userId: target.id } }),
  ])
  await writeAudit({
    action: "user.deactivated",
    actor,
    targetId: target.id,
    message: `${actor.name} deactivated ${target.name} (${target.email}).`,
  })
}

/** Reactivate: the account can sign in again. */
export async function reactivateUser(
  actor: NonNullable<Actor>,
  userId: string
) {
  const target = await findTarget(userId)
  if (!target.banned) return

  await db.user.update({
    where: { id: target.id },
    data: { banned: false, banReason: null, banExpires: null },
  })
  await writeAudit({
    action: "user.reactivated",
    actor,
    targetId: target.id,
    message: `${actor.name} reactivated ${target.name} (${target.email}).`,
  })
}

/** What the audit log says an admin did (a switch, not a lookup by key). */
function settingSentence(key: AppSettingKey, on: boolean) {
  switch (key) {
    case "signupsOpen":
      return on ? "opened new sign-ups" : "closed new sign-ups"
    case "maintenance":
      return on ? "turned maintenance mode on" : "turned maintenance mode off"
  }
}

/** One switch from the Security tab, with its own log entry. */
export async function setAppSetting(
  actor: NonNullable<Actor>,
  key: AppSettingKey,
  value: boolean
) {
  await updateAppSetting(key, value)
  await writeAudit({
    action: `setting.${key}`,
    actor,
    message: `${actor.name} ${settingSentence(key, value)}.`,
  })
}

async function findTarget(userId: string) {
  const target = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true, banned: true },
  })
  if (!target) throw new AppError("NOT_FOUND", "That user no longer exists.")
  return target
}
