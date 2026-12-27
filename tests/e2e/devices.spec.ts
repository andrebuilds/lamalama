import { expect, test } from "./fixtures"

test("signs out a device you no longer use", async ({
  page,
  secondDevice: _device,
}) => {
  await page.goto("/settings/devices")
  const devices = page.getByRole("list", { name: "Devices" })
  await expect(devices.getByRole("listitem")).toHaveCount(2)
  await expect(devices.getByText("This device")).toHaveCount(1)

  await page.getByRole("button", { name: "Sign out Firefox on Linux" }).click()
  await expect(
    page.getByText("Firefox on Linux is signed out", { exact: true })
  ).toBeVisible()
  await expect(devices.getByRole("listitem")).toHaveCount(1)
  // Still signed in here.
  await page.reload()
  await expect(devices.getByText("This device")).toBeVisible()
})
