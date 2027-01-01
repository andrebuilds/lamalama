import { expect, giveAiKeys, test } from "./fixtures"
import { expectNoViolations } from "./helpers/axe"

test("a pasted key says whose it is and what it unlocks", async ({
  page,
  signedInUser: _user,
}) => {
  await page.goto("/welcome")
  const field = page.getByLabel("Your API key")
  await expect(page.getByRole("link", { name: /^Get a key/ })).toHaveCount(4)
  await expectNoViolations(page)

  await field.fill("sk-ant-api03-not-a-real-key")
  await expect(page.getByText("Anthropic key: what it unlocks")).toBeVisible()
  await expect(page.getByText(/No subtitles: Anthropic/)).toBeVisible()

  await field.fill("AIzaSy-not-a-real-key-either")
  await expect(
    page.getByText("Google Gemini key: what it unlocks")
  ).toBeVisible()
  await expect(page.getByText(/each word lit up/)).toBeVisible()
  await expectNoViolations(page)

  await field.fill("this is not anybody's key")
  await page.getByRole("button", { name: "Save key" }).click()
  await expect(page.getByText(/We don’t recognise this key/)).toBeVisible()
})

test("with two keys, you choose which one runs the AI", async ({
  page,
  signedInUser,
}) => {
  await page.goto("/settings/api-key")
  await expect(page.getByText("No key saved yet")).toBeVisible()
  await giveAiKeys(signedInUser, ["anthropic", "google"])
  await page.reload()

  const main = page
    .getByRole("listitem")
    .filter({ hasText: "Runs your AI editing" })
  await expect(main).toContainText("Anthropic")
  await expect(page.getByText("sk-ant-••••0011")).toBeVisible()
  await expectNoViolations(page)

  await page
    .getByRole("button", { name: "Use for AI editing with Google Gemini" })
    .click()
  await expect(main).toContainText("Google Gemini")

  await page
    .getByRole("button", { name: "Remove the Google Gemini key" })
    .click()
  await expect(main).toContainText("Anthropic")
})
