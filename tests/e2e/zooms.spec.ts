import { expect, hasDatabase, test } from "./fixtures"
import { makeAppVideo } from "./helpers/app-video"
import { expectNoViolations } from "./helpers/axe"
import { createKitByHand } from "./helpers/brand-kits"

const hasStorage = Boolean(process.env.NEON_BRANCH || process.env.STORAGE_TESTS)

test.skip(
  !hasDatabase || !hasStorage,
  "Needs a database (DATABASE_URL_UNPOOLED), a bucket and the worker"
)

test("zooms found in a clip: turn on, move, change, remove, undo", async ({
  page,
  signedInUser: _user,
  consoleProblems,
}) => {
  test.setTimeout(150_000)
  await createKitByHand(page)
  await page.getByRole("tab", { name: "Footage" }).click()
  await page.getByTestId("footage-file").setInputFiles(await makeAppVideo())
  const card = page.getByRole("listitem").filter({ hasText: "App demo" })
  await expect(card.getByText("Ready")).toBeVisible({ timeout: 60_000 })
  await card.getByRole("link", { name: "App demo" }).click()

  const saved = page.getByText("Saved", { exact: true })
  const track = page.getByRole("group", { name: "Zooms", exact: true })
  const zooms = track.getByRole("button")
  await page
    .getByRole("tablist", { name: "Editor tools" })
    .getByRole("tab", { name: "Camera" })
    .click()

  // An upload may be edited already: its zoom waits to be turned on.
  const onOff = page.getByRole("switch", { name: "1 zoom on your clicks" })
  await expect(onOff).toBeVisible({ timeout: 30_000 })
  await expect(onOff).not.toBeChecked()
  await expect(zooms).toHaveCount(0)
  await onOff.click()
  await expect(zooms).toHaveCount(1)
  // There by the time the panel opens, out when it's gone.
  await expect(zooms).toHaveAccessibleName(
    /^Zoom 1\.7× from 0:02\.\d to 0:0[78]\.\d$/
  )
  await expect(saved).toBeVisible()
  await expectNoViolations(page)

  await page.getByRole("button", { name: "Strong", exact: true }).click()
  await expect(zooms).toHaveAccessibleName(/^Zoom 2\.2×/)

  // Picking one shows the camera there, and its settings.
  await zooms.click()
  await expect(
    page.getByRole("heading", { name: /^Zoom at 0:02/ })
  ).toBeVisible()
  await expect
    .poll(async () => {
      const transform = await page
        .getByTestId("camera-frame")
        .evaluate((el) => (el as HTMLElement).style.transform)
      return Number(/scale\(([\d.]+)\)/.exec(transform)?.[1])
    })
    .toBeGreaterThan(1.9)
  await expectNoViolations(page)

  // Dragging its end makes it longer; arrow keys move it.
  const before = (await zooms.boundingBox())!
  const middle = before.y + before.height / 2
  await page.mouse.move(before.x + before.width - 3, middle)
  await page.mouse.down()
  await page.mouse.move(before.x + before.width + 60, middle, { steps: 6 })
  await page.mouse.up()
  await expect
    .poll(async () => (await zooms.boundingBox())!.width)
    .toBeGreaterThan(before.width + 40)
  const name = await zooms.getAttribute("aria-label")
  await zooms.focus()
  await page.keyboard.press("ArrowRight")
  await expect(zooms).not.toHaveAccessibleName(name!)
  await expect(saved).toBeVisible()

  // It survives a reload, and Delete removes it; undo brings it back.
  const moved = await zooms.getAttribute("aria-label")
  await page.reload()
  await expect(zooms).toHaveAccessibleName(moved!)
  await zooms.click()
  await page.keyboard.press("Delete")
  await expect(zooms).toHaveCount(0)
  await page.keyboard.press("ControlOrMeta+z")
  await expect(zooms).toHaveCount(1)

  // One more, where nothing happens: it asks where to look.
  await page.getByRole("slider", { name: "Playhead" }).focus()
  await page.keyboard.press("Home")
  await page.getByRole("button", { name: /^Zoom in at 0:00/ }).click()
  await expect(zooms).toHaveCount(2)
  await expect(
    page.getByRole("button", { name: "Click the video" })
  ).toBeVisible()
  await page.getByRole("button", { name: "Remove zoom" }).click()
  await expect(zooms).toHaveCount(1)
  await expect(saved).toBeVisible()
  expect(consoleProblems).toEqual([])
})
