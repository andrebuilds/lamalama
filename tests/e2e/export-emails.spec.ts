import { randomUUID } from "node:crypto"

import pg from "pg"

import { expect, hasDatabase, test } from "./fixtures"

test.skip(!hasDatabase, "Signed-in tests need a database")

async function withDb<T>(run: (db: pg.Client) => Promise<T>) {
  const db = new pg.Client({
    connectionString: process.env.DATABASE_URL_UNPOOLED,
  })
  await db.connect()
  try {
    return await run(db)
  } finally {
    await db.end()
  }
}

test("export emails can be turned off in Settings", async ({
  page,
  signedInUser,
}) => {
  await page.goto("/settings/profile")
  const emails = page.getByRole("switch", { name: "Your exports" })
  await expect(emails).toBeChecked()
  await emails.click()
  await expect(page.getByText("Export emails are off")).toBeVisible()

  await page.reload()
  await expect(emails).not.toBeChecked()
  const { rows } = await withDb((db) =>
    db.query(`select "exportEmails" from users where id = $1`, [
      signedInUser.id,
    ])
  )
  expect(rows[0].exportEmails).toBe(false)
})

test("the link in an export email opens the export, in its workspace", async ({
  page,
  signedInUser,
}) => {
  const id = randomUUID()
  await withDb(async (db) => {
    await db.query(
      `insert into workspaces (id, name, "updatedAt") values ($1, 'Acme team', now())`,
      [id]
    )
    await db.query(
      `insert into memberships (id, "userId", "workspaceId", role) values ($1, $2, $1, 'EDITOR')`,
      [id, signedInUser.id]
    )
    await db.query(
      `insert into brand_kits (id, "workspaceId", name, url, "updatedAt") values ($1, $1, 'Acme', 'https://acme.app/', now())`,
      [id]
    )
    await db.query(
      `insert into projects (id, "workspaceId", "brandKitId", name, "updatedAt") values ($1, $1, $1, 'Launch video', now())`,
      [id]
    )
    await db.query(
      `insert into exports (id, "workspaceId", "projectId", shape, status, name, "errorMessage", "requestedById", "updatedAt")
       values ($1, $1, $1, '9:16', 'FAILED', 'Launch video', 'Something broke.', $2, now())`,
      [id, signedInUser.id]
    )
  })
  try {
    // Another workspace (the personal one) is active.
    await page.goto("/dashboard")
    await page.goto(`/exports/${id}`)
    await expect(page).toHaveURL(new RegExp(`/videos/${id}\\?export=9%3A16`))
    const dialog = page.getByRole("dialog", { name: "Export and share" })
    await expect(dialog).toBeVisible()
    await expect(
      dialog.getByRole("button", { name: /Portrait/ })
    ).toHaveAttribute("aria-pressed", "true")

    // Somebody else's or deleted: the list of videos.
    await page.goto(`/exports/${randomUUID()}`)
    await expect(page).toHaveURL(/\/videos$/)
  } finally {
    await withDb((db) => db.query("delete from workspaces where id = $1", [id]))
  }
})
