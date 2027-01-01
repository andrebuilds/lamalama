import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectNoViolations } from "./helpers/axe"

const llama = (page: Page) => page.getByTestId("llama")
const touchIt = (page: Page) =>
  page.getByRole("button", { name: "Pet the llama" })

async function callLlama(page: Page) {
  await page.getByRole("button", { name: "Play with our llama" }).click()
  await expect(llama(page)).toHaveAttribute("data-mode", /idle|walk/)
}

/** Opens its menu with the keyboard, wherever it has walked to. */
async function openMenu(page: Page) {
  await touchIt(page).press("ArrowDown")
  await expect(page.getByRole("menu")).toBeVisible()
}

test("it says how to play, and a right click opens its menu", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "with a mouse")
  await page.goto("/")
  await callLlama(page)
  await expect(page.getByText("Right-click me!")).toHaveAttribute(
    "data-shown",
    "true"
  )
  const point = await touchIt(page).evaluate((button) => {
    const { left, top, width, height } = button.getBoundingClientRect()
    for (const x of [0.25, 0.75, 0.5]) {
      for (const y of [0.5, 0.6, 0.75]) {
        const at = [left + width * x, top + height * y] as const
        if (document.elementFromPoint(...at) === button) return at
      }
    }
    return null
  })
  await page.mouse.move(point![0], point![1])
  await page.mouse.click(point![0], point![1], { button: "right" })
  await expect(page.getByRole("menu")).toBeVisible()
  await expectNoViolations(page)
  await page.keyboard.press("Escape")
  await expect(page.getByRole("menu")).toHaveCount(0)
})

test("on a phone, holding a finger on it opens the menu clear of both", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "with a finger")
  await page.goto("/")
  await callLlama(page)
  await expect(page.getByText("Press and hold me!")).toBeAttached()
  const point = await touchIt(page).evaluate((button) => {
    const { left, top, width, height } = button.getBoundingClientRect()
    return { x: left + width * 0.5, y: top + height * 0.6 }
  })
  const touch = await page.context().newCDPSession(page)
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [point],
  })
  const menu = page.getByRole("menu")
  await expect(menu).toBeVisible()
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  })
  const box = (await menu.boundingBox())!
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y + box.height).toBeLessThan(point.y)
  // Lifting the finger hasn't pressed anything.
  await expect(
    page.getByRole("menuitemcheckbox", { name: "Blanket" })
  ).toBeChecked()
})

test("it can be dressed, and only what it wears is downloaded", async ({
  page,
}) => {
  const worn: string[] = []
  page.on("request", (request) => {
    const match = /\/llama\/wear\/(.+)\.webp/.exec(request.url())
    if (match) worn.push(match[1]!)
  })
  await page.goto("/")
  await callLlama(page)
  expect(worn).toEqual(["blanket"])

  await openMenu(page)
  await page.getByRole("menuitem", { name: "Hat" }).click()
  await page.getByRole("menuitemradio", { name: "Beanie" }).click()
  await expect(
    page.getByRole("menuitemradio", { name: "Beanie" })
  ).toBeChecked()
  await expect.poll(() => worn).toEqual(["blanket", "beanie"])
  await expectNoViolations(page)
})

async function ask(page: Page, name: string) {
  await openMenu(page)
  await page.getByRole("menuitem", { name }).click()
}
const expectMode = (page: Page, mode: string | RegExp) =>
  expect(llama(page)).toHaveAttribute("data-mode", mode, { timeout: 15_000 })

test("it dances, jumps and naps when asked", async ({ page }) => {
  await page.goto("/")
  await callLlama(page)
  await ask(page, "Jump for joy")
  await expectMode(page, "jump")
  await ask(page, "Dance")
  await expectMode(page, "dance")
  await ask(page, "Take a nap")
  await expectMode(page, "sleep")
  await ask(page, "Wake it up")
  await expectMode(page, /idle|walk/)
})

test("it chases the ball and kicks it", async ({ page }) => {
  await page.goto("/")
  await callLlama(page)
  await ask(page, "Give it a ball")
  const ball = page.getByRole("button", { name: "Throw the ball" })
  await expect(ball).toBeVisible()
  await expectMode(page, "kick")
  await ball.press("Enter")
  await ask(page, "Put the ball away")
  await expect(ball).toHaveCount(0)
})
