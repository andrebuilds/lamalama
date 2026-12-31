import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectNoViolations } from "./helpers/axe"

const call = (page: Page) =>
  page.getByRole("button", { name: "Play with our llama" })
const sendHome = (page: Page) =>
  page.getByRole("button", { name: "Send the llama home" })
const llama = (page: Page) => page.getByTestId("llama")
const mode = (page: Page) => llama(page).getAttribute("data-mode")

/** Calls it, and waits until it has its feet on the ground. */
async function callLlama(page: Page) {
  await call(page).click()
  await expect(sendHome(page)).toBeVisible()
  await expect(llama(page)).toHaveAttribute("data-mode", /idle|walk/)
}

test("the llama comes when called, can be petted, and goes home", async ({
  page,
}) => {
  // It comes even with less motion asked for: the click asked for more.
  await page.emulateMedia({ reducedMotion: "reduce" })
  const downloads: string[] = []
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/llama/")) {
      downloads.push(request.url())
    }
  })
  await page.goto("/")
  await expect(call(page)).toBeVisible()
  expect(downloads).toEqual([])

  await callLlama(page)
  await expectNoViolations(page)

  // From the keyboard; with the pointer it's a stroke or a tap.
  await page.getByRole("button", { name: "Pet the llama" }).press("Enter")
  await expect(llama(page)).toHaveAttribute("data-mode", "pet")
  await expect(llama(page).getByText("♥").first()).toBeVisible()
  await expect(llama(page).getByText("♥")).toHaveCount(0)

  await sendHome(page).click()
  await expect(llama(page)).toHaveCount(0, { timeout: 20_000 })
  await expect(call(page)).toBeVisible()
})

test("it can be picked up, and what's under it still works", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "dragged with a mouse")
  await page.goto("/")
  await callLlama(page)

  // By the back, wherever it has walked to.
  const back = await page
    .getByRole("button", { name: "Pet the llama" })
    .evaluate((button) => {
      const { left, top, width, height } = button.getBoundingClientRect()
      const at = [0.25, 0.75].map((x) => [
        left + width * x,
        top + height * 0.55,
      ])
      return at.find(
        ([x, y]) => document.elementFromPoint(x!, y!) === button
      ) as [number, number]
    })
  await page.mouse.move(...back)
  await page.mouse.down()
  const link = page.getByRole("link", { name: "Make your first video" })
  const box = (await link.boundingBox())!
  const over = [box.x + box.width / 2, box.y + box.height / 2] as const
  await page.mouse.move(over[0], over[1], { steps: 8 })
  expect(await mode(page)).toBe("held")
  // Held in front of the link: a click there is still the link's.
  await page.mouse.up()
  await page.mouse.click(...over)
  await expect(page).toHaveURL(/\/(sign-up|sign-in|dashboard)/)
})

test("the llama that can't be downloaded says so", async ({ page }) => {
  await page.route("**/llama/*.webp", (route) => route.abort())
  await page.goto("/")
  await call(page).click()
  await expect(page.getByText("The llama got lost on the way")).toBeVisible()
  await expect(call(page)).toBeVisible()
})

test("it lives in the app too, and stays while you navigate", async ({
  page,
  signedInUser: _user,
  isMobile,
  consoleProblems,
}) => {
  await page.goto("/dashboard")
  await callLlama(page)
  await expectNoViolations(page)
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  )
  expect(overflow).toBeLessThanOrEqual(0)
  if (!isMobile) {
    await page.getByRole("link", { name: "Brand kits" }).first().click()
    await expect(page).toHaveURL(/brand/)
    await expect(llama(page)).toBeVisible()
  }
  expect(consoleProblems).toEqual([])
})
