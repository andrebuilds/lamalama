import { expect, hasDatabase, test } from "./fixtures"

test.skip(
  !hasDatabase,
  "Signed-in tests need a database (DATABASE_URL_UNPOOLED)"
)

const isMobile = (projectName: string) => projectName === "mobile"

test("the admin console doesn’t exist for regular users", async ({
  page,
  signedInUser: _user,
}, testInfo) => {
  await page.goto("/admin/users")

  await expect(page).toHaveURL(/\/dashboard$/)
  if (isMobile(testInfo.project.name)) {
    await page.getByRole("button", { name: "Toggle Sidebar" }).click()
  }
  const sidebar = page.locator('[data-slot="sidebar"]').last()
  await expect(sidebar.getByRole("link", { name: "Videos" })).toBeVisible()
  await expect(sidebar.getByRole("link", { name: "Admin" })).toHaveCount(0)
})

test("the audit log export answers 403 to regular users", async ({
  page,
  signedInUser: _user,
}) => {
  const response = await page.request.get("/admin/logs/export", {
    maxRedirects: 0,
  })

  expect(response.status()).toBe(403)
})

test("an admin adds a user, deactivates them and finds both in the log", async ({
  page,
  adminUser,
  consoleProblems,
}, testInfo) => {
  const email = `katherine-${adminUser.id}@example.com`

  await page.goto("/dashboard")
  if (isMobile(testInfo.project.name)) {
    await page.getByRole("button", { name: "Toggle Sidebar" }).click()
  }
  await page
    .locator('[data-slot="sidebar"]')
    .last()
    .getByRole("link", { name: "Admin" })
    .click()

  await expect(page).toHaveURL(/\/admin$/)
  await expect(
    page.getByRole("heading", { level: 1, name: "Admin" })
  ).toBeVisible()
  const tabs = page.getByRole("tablist", { name: "Admin" })
  for (const name of ["Overview", "Users", "Add user", "Security", "Logs"]) {
    await expect(tabs.getByRole("tab", { name })).toBeVisible()
  }

  // Add user
  await tabs.getByRole("tab", { name: "Add user" }).click()
  await expect(page).toHaveURL(/\/admin\/users\/new$/)
  await page.getByLabel("Name").fill("Katherine Johnson")
  await page.getByLabel("Email").fill(email)
  await page.getByRole("button", { name: "Add user" }).click()
  await expect(page.getByText("Katherine Johnson added")).toBeVisible()

  // Deactivate them from the Users tab
  await page.goto(`/admin/users?q=${encodeURIComponent(email)}`)
  const row = page.getByRole("row").filter({ hasText: email })
  await expect(row.getByText("Inactive")).toBeVisible()
  await row.getByRole("button", { name: "Deactivate" }).click()
  await page
    .getByRole("alertdialog", { name: "Deactivate Katherine Johnson?" })
    .getByRole("button", { name: "Deactivate" })
    .click()
  await expect(row.getByRole("button", { name: "Reactivate" })).toBeVisible()
  await expect(row.getByText("Deactivated")).toBeVisible()

  // Both show up in the log, as sentences
  await tabs.getByRole("tab", { name: "Logs" }).click()
  await expect(page).toHaveURL(/\/admin\/logs$/)
  const main = page.getByRole("main")
  await expect(
    main.getByText(`Ada Lovelace added Katherine Johnson (${email}).`)
  ).toBeVisible()
  await expect(
    main.getByText(`Ada Lovelace deactivated Katherine Johnson (${email}).`)
  ).toBeVisible()

  // The admin's own row has no actions: admins can't be deactivated.
  await page.goto(`/admin/users?q=${adminUser.id}`)
  // Katherine's email contains the admin's, so match the email exactly.
  const ownRow = page
    .getByRole("row")
    .filter({ has: page.getByText(adminUser.email, { exact: true }) })
  await expect(ownRow.getByText("Admin", { exact: true })).toBeVisible()
  await expect(ownRow.getByRole("button")).toHaveCount(0)

  expect(consoleProblems).toEqual([])
})
