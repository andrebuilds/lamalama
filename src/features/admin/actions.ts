"use server"

import { revalidatePath } from "next/cache"
import { unstable_rethrow } from "next/navigation"
import { z } from "zod"

import { requireAdmin } from "@/features/auth"
import { AppError } from "@/shared/lib/errors"
import { err, ok, toResultError, type Result } from "@/shared/lib/result"

import { createUserSchema, updateSettingSchema, userIdSchema } from "./schema"
import * as service from "./service"

// Every action starts with requireAdmin(): a non-admin is redirected, the
// same as on the pages, and nothing runs.

async function currentActor() {
  const { user } = await requireAdmin()
  return { id: user.id, name: user.name }
}

/** Add user tab: a regular user with no password, and a welcome email. */
export async function createUser(
  _previous: Result<{ name: string; email: string }> | null,
  formData: FormData
): Promise<Result<{ name: string; email: string }>> {
  try {
    const parsed = createUserSchema.safeParse({
      name: formData.get("name"),
      email: formData.get("email"),
    })
    if (!parsed.success) {
      throw new AppError("VALIDATION", "Check the name and email.", {
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      })
    }

    const actor = await currentActor()
    const user = await service.createUserAsAdmin(actor, parsed.data)

    revalidatePath("/admin", "layout")
    return ok({ name: user.name, email: user.email })
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

export async function deactivateUser(
  userId: unknown
): Promise<Result<{ deactivated: true }>> {
  try {
    const parsed = userIdSchema.safeParse(userId)
    if (!parsed.success) {
      throw new AppError("NOT_FOUND", "That user no longer exists.")
    }

    const actor = await currentActor()
    await service.deactivateUser(actor, parsed.data)

    revalidatePath("/admin", "layout")
    return ok({ deactivated: true })
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

export async function reactivateUser(
  userId: unknown
): Promise<Result<{ reactivated: true }>> {
  try {
    const parsed = userIdSchema.safeParse(userId)
    if (!parsed.success) {
      throw new AppError("NOT_FOUND", "That user no longer exists.")
    }

    const actor = await currentActor()
    await service.reactivateUser(actor, parsed.data)

    revalidatePath("/admin", "layout")
    return ok({ reactivated: true })
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

/** Security tab: saves one switch, leaving the other as it is. */
export async function updateSetting(
  input: unknown
): Promise<Result<{ key: string; value: boolean }>> {
  try {
    const parsed = updateSettingSchema.safeParse(input)
    if (!parsed.success) {
      throw new AppError("VALIDATION", "That setting doesn’t exist.")
    }

    const actor = await currentActor()
    await service.setAppSetting(actor, parsed.data.key, parsed.data.value)

    // Maintenance mode shows in every app layout.
    revalidatePath("/", "layout")
    return ok(parsed.data)
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}
