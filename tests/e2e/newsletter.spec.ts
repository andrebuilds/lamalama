import { randomBytes, randomUUID } from "node:crypto"

import pg from "pg"

import { expect, hasDatabase, test } from "./fixtures"
import { expectNoViolations } from "./helpers/axe"

test.skip(!hasDatabase, "Needs a database")

async function query(sql: string, values: unknown[]) {
  const db = new pg.Client({
    connectionString: process.env.DATABASE_URL_UNPOOLED,
  })
  await db.connect()
  try {
    return (await db.query(sql, values)).rows
  } finally {
    await db.end()
  }
}

const forget = (email: string) =>
  query("delete from newsletter_subscribers where email = $1", [email])

test("the newsletter is off until chosen, in Settings", async ({
  page,
  signedInUser,
}) => {
  try {
    await page.goto("/settings/emails")
    const newsletter = page.getByRole("switch", { name: "Newsletter" })
    await expect(newsletter).not.toBeChecked()
    await newsletter.click()
    await expect(page.getByText("You’re on the newsletter")).toBeVisible()
    await page.reload()
    await expect(newsletter).toBeChecked()

    await newsletter.click()
    await expect(page.getByText("You’re off the newsletter")).toBeVisible()
    await page.reload()
    await expect(newsletter).not.toBeChecked()
  } finally {
    await forget(signedInUser.email.toLowerCase())
  }
})

test("the welcome page offers it, never ticked", async ({
  page,
  signedInUser,
}) => {
  try {
    await page.goto("/welcome")
    const choice = page.getByRole("checkbox", { name: /Email me when/ })
    await expect(choice).not.toBeChecked()
    await expectNoViolations(page)
    await choice.click()
    await expect(page.getByText("You’re on the newsletter")).toBeVisible()
    await page.reload()
    await expect(choice).toBeChecked()
  } finally {
    await forget(signedInUser.email.toLowerCase())
  }
})

test("the changelog form asks for a real address", async ({ page }) => {
  await page.goto("/changelog")
  await page.getByRole("textbox", { name: "Email" }).fill("not an address")
  await page.getByRole("button", { name: "Subscribe" }).click()
  await expect(page.getByText("Enter a valid email address.")).toBeVisible()
  await expectNoViolations(page)
})

test("the link in the email confirms, with a click", async ({ page }) => {
  const id = randomUUID()
  const email = `reader-${id}@example.com`
  const token = randomBytes(32).toString("base64url")
  const confirmed = async () =>
    (
      await query(
        `select "confirmedAt", "unsubscribedAt" from newsletter_subscribers where id = $1`,
        [id]
      )
    )[0]
  await query(
    `insert into newsletter_subscribers (id, email, source, token, "updatedAt") values ($1, $2, 'changelog', $3, now())`,
    [id, email, token]
  )
  try {
    // Opening the link isn't enough: mail scanners open links too.
    await page.goto(`/newsletter/confirm/${token}`)
    await expect(page.getByText(email)).toBeVisible()
    expect((await confirmed()).confirmedAt).toBeNull()
    await expectNoViolations(page)
    await page.getByRole("button", { name: "Confirm" }).click()
    await expect(
      page.getByRole("heading", { name: "You’re on the list" })
    ).toBeVisible()
    expect((await confirmed()).confirmedAt).not.toBeNull()

    // Someone who left isn't put back by the old link.
    await query(
      `update newsletter_subscribers set "unsubscribedAt" = now() where id = $1`,
      [id]
    )
    await page.goto(`/newsletter/confirm/${token}`)
    await expect(
      page.getByRole("heading", { name: "This link doesn’t work any more" })
    ).toBeVisible()
  } finally {
    await forget(email)
  }
})

test("an admin sees who asked for the newsletter, and can remove them", async ({
  page,
  adminUser,
}) => {
  const id = randomUUID()
  const email = `reader-${adminUser.id}@example.com`.toLowerCase()
  await query(
    `insert into newsletter_subscribers (id, email, source, token, "confirmedAt", "updatedAt") values ($1, $2, 'changelog', $3, now(), now())`,
    [id, email, randomBytes(32).toString("base64url")]
  )
  try {
    await page.goto("/admin")
    await page
      .getByRole("tablist", { name: "Admin" })
      .getByRole("tab", { name: "Newsletter" })
      .click()
    await expect(page).toHaveURL(/\/admin\/newsletter$/)
    await page
      .getByRole("searchbox", { name: "Search subscribers" })
      .fill(email)
    await page.getByRole("button", { name: "Search" }).click()
    const row = page.getByRole("row").filter({ hasText: email })
    await expect(row).toContainText("Subscribed")
    await expect(row).toContainText("Changelog form")
    await expectNoViolations(page)

    await row.getByRole("button", { name: `Remove ${email}` }).click()
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Remove" })
      .click()
    await expect(page.getByText(`${email} removed`)).toBeVisible()
    await expect(page.getByText("Nobody here")).toBeVisible()
  } finally {
    await forget(email)
  }
})

test("an admin previews a newsletter before it goes out", async ({
  page,
  adminUser: _admin,
}) => {
  await page.goto("/admin/newsletter")
  await page.getByRole("link", { name: "Your videos have their sound" }).click()
  await expect(
    page
      .frameLocator("iframe")
      .getByRole("heading", { name: "Your videos have their sound" })
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Send me a test" })
  ).toBeVisible()
  await expectNoViolations(page)
})

test("the newsletter tab doesn’t exist for regular users", async ({
  page,
  signedInUser: _user,
}) => {
  await page.goto("/admin/newsletter/sound")
  await expect(page).toHaveURL(/\/dashboard$/)
})
