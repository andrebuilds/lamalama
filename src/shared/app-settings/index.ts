import "server-only"

import { cache } from "react"

import { db } from "@/shared/db"

/**
 * App-wide switches from the admin console (Security tab), kept in one
 * row. Lives in shared: auth reads it at sign-up and the app layouts read
 * it for maintenance mode.
 */
export type AppSettings = {
  /** Off: only users added by an admin, or invited, can join. */
  signupsOpen: boolean
  /** On: everyone but admins sees a maintenance notice. */
  maintenance: boolean
}

export type AppSettingKey = keyof AppSettings

const SETTINGS_ID = "app"

/** What applies before an admin saves anything, or when the read fails. */
export const defaultAppSettings: AppSettings = {
  signupsOpen: true,
  maintenance: false,
}

/**
 * The current settings, cached for one request. If the database can't be
 * read, the defaults apply: they lock nobody out.
 */
export const getAppSettings = cache(async (): Promise<AppSettings> => {
  try {
    const row = await db.appSetting.findUnique({ where: { id: SETTINGS_ID } })
    if (!row) return defaultAppSettings
    return { signupsOpen: row.signupsOpen, maintenance: row.maintenance }
  } catch (error) {
    console.warn("Couldn't read app settings; using defaults", error)
    return defaultAppSettings
  }
})

/** Saves one switch, leaving the other as it is. */
export async function updateAppSetting(key: AppSettingKey, value: boolean) {
  // Spelled out per key: never a field name taken from the input.
  const change =
    key === "signupsOpen" ? { signupsOpen: value } : { maintenance: value }
  await db.appSetting.upsert({
    where: { id: SETTINGS_ID },
    create: { id: SETTINGS_ID, ...change },
    update: change,
  })
}
