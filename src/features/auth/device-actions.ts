"use server"

import { revalidatePath } from "next/cache"
import { unstable_rethrow } from "next/navigation"
import { z } from "zod"

import { AppError } from "@/shared/lib/errors"
import { err, ok, toResultError, type Result } from "@/shared/lib/result"

import { requireUser } from "./queries"
import * as service from "./service"

const page = "/settings/devices"

/** Ends one of your sessions. This one ends with the Sign out button. */
export async function signOutDevice(id: unknown): Promise<Result<null>> {
  try {
    const parsed = z.string().min(1).max(100).safeParse(id)
    if (!parsed.success) {
      throw new AppError("VALIDATION", "That device isn’t on the list.")
    }
    const { user, session } = await requireUser()
    if (parsed.data !== session.id) {
      await service.signOutDevice(user.id, parsed.data)
    }
    revalidatePath(page)
    return ok(null)
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}

export async function signOutOtherDevices(): Promise<Result<null>> {
  try {
    const { user, session } = await requireUser()
    await service.signOutOtherDevices(user.id, session.id)
    revalidatePath(page)
    return ok(null)
  } catch (error) {
    unstable_rethrow(error)
    return err(toResultError(error))
  }
}
