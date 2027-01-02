import { readFile } from "node:fs/promises"

import {
  expect,
  giveAiKeys,
  giveTranscript,
  hasDatabase,
  test,
} from "./fixtures"
import { makeAppVideo } from "./helpers/app-video"
import { expectNoViolations } from "./helpers/axe"
import { createKitByHand } from "./helpers/brand-kits"

const hasStorage = Boolean(process.env.NEON_BRANCH || process.env.STORAGE_TESTS)

test.skip(
  !hasDatabase || !hasStorage,
  "Needs a database (DATABASE_URL_UNPOOLED), a bucket and the worker"
)

/** A line whose words are said one every half second from `fromMs`. */
const line = (fromMs: number, text: string) => ({
  words: text.split(" ").map((word, i) => ({
    text: word,
    startMs: fromMs + i * 500,
    endMs: fromMs + i * 500 + 400,
  })),
})

test("subtitles: which key they need, then look, fix, follow cuts, download", async ({
  page,
  signedInUser: user,
  consoleProblems,
}) => {
  test.setTimeout(150_000)
  await createKitByHand(page)
  await giveAiKeys(user, ["anthropic"])
  await page.getByRole("tab", { name: "Footage" }).click()
  await page.getByTestId("footage-file").setInputFiles(await makeAppVideo())
  const card = page.getByRole("listitem").filter({ hasText: "App demo" })
  await expect(card.getByText("Ready")).toBeVisible({ timeout: 60_000 })
  await card.getByRole("link", { name: "App demo" }).click()

  const openPanel = () =>
    page
      .getByRole("tablist", { name: "Editor tools" })
      .getByRole("tab", { name: "Subtitles" })
      .click()
  const generate = page.getByRole("button", { name: "Generate subtitles" })
  const saved = page.getByText("Saved", { exact: true })
  const subtitles = page.getByTestId("subtitles")

  // Anthropic can't transcribe: says which keys can.
  await openPanel()
  await expect(page.getByText(/None of your keys can transcribe/)).toBeVisible()
  await expect(page.getByRole("link", { name: "Add a key" })).toHaveAttribute(
    "href",
    "/settings/api-key"
  )
  await expect(generate).toHaveCount(0)
  await expectNoViolations(page)

  // With a key that can, it says where the sound goes before sending it.
  await giveAiKeys(user, ["openai"])
  await page.reload()
  await openPanel()
  await expect(generate).toBeEnabled()
  await expect(
    page.getByText(/sends the clip’s sound, and nothing else, to OpenAI/)
  ).toBeVisible()

  await giveTranscript(user, "App demo", {
    version: 1,
    id: "t1",
    provider: "openai",
    estimated: true,
    lines: [
      line(1000, "Welcome to lama lama today."),
      line(5000, "Open the lama lama panel."),
      line(9000, "And we are done."),
    ],
  })
  await page.reload()
  await openPanel()
  const lines = page.getByRole("textbox", { name: /^(Line at|Cut line)/ })
  await expect(lines).toHaveCount(3)
  await expect(subtitles).toHaveCount(0)

  // A line shows itself on the video, its first word lit.
  await page.getByRole("button", { name: "Go to 0:05.0" }).click()
  await expect(subtitles).toHaveText("Open the lama lama panel.")
  const colorOf = (word: string) =>
    subtitles
      .getByText(word, { exact: true })
      .evaluate((el) => getComputedStyle(el).color)
  expect(await colorOf("Open")).not.toBe(await colorOf("panel."))
  await expectNoViolations(page)

  // The word being said takes the colour picked for it, until it's the
  // brand's again.
  const brand = page.getByRole("button", { name: "Brand", exact: true })
  await expect(brand).toHaveAttribute("aria-pressed", "true")
  await page.getByRole("button", { name: "Use #facc15" }).click()
  await expect.poll(() => colorOf("Open")).toBe("rgb(250, 204, 21)")
  await expectNoViolations(page)

  // Look, colour and place are kept.
  await page.getByRole("button", { name: "Box", exact: true }).click()
  await page.getByRole("button", { name: "Top", exact: true }).click()
  const place = () =>
    subtitles.evaluate((el) => {
      const text = el.firstElementChild!.getBoundingClientRect()
      const stage = el.getBoundingClientRect()
      return (text.top + text.height / 2 - stage.top) / stage.height
    })
  await expect.poll(place).toBeLessThan(0.2)

  // The same mistake, fixed everywhere; then one line by hand.
  await page.getByLabel("It wrote").fill("lama lama")
  await page.getByLabel("Change to").fill("LamaLama")
  await page.getByRole("button", { name: "Change 2 places" }).click()
  await expect(subtitles).toHaveText("Open the LamaLama panel.")
  await lines.nth(2).fill("And that is it.")
  await lines.nth(2).press("Enter")
  await expect(subtitles).toHaveText("And that is it.")
  await expect(saved).toBeVisible()
  await page.reload()
  await openPanel()
  await expect(lines.nth(0)).toHaveValue("Welcome to LamaLama today.")
  await expect(lines.nth(2)).toHaveValue("And that is it.")
  await expect(
    page.getByRole("button", { name: "Box", exact: true })
  ).toHaveAttribute("aria-pressed", "true")
  await expect(
    page.getByRole("button", { name: "Use #facc15" })
  ).toHaveAttribute("aria-pressed", "true")
  await brand.click()

  // Emptying a line takes it away; undo brings it back.
  await lines.nth(1).fill("")
  await lines.nth(1).press("Enter")
  await expect(lines).toHaveCount(2)
  await page.getByRole("button", { name: /^Undo/ }).click()
  await expect(lines).toHaveCount(3)

  // Cut the start of the clip, up to 0:05: the first line goes with it.
  await page.getByRole("button", { name: "Go to 0:05.0" }).click()
  await page.getByTestId("stage-box").click()
  await page.keyboard.press("s")
  const tabs = page.getByRole("tablist", { name: "Editor tools" })
  await expect(tabs.getByRole("tab", { name: "Cuts" })).toHaveAttribute(
    "aria-selected",
    "true"
  )
  await page.getByRole("button", { name: /^Part 1/ }).click()
  await page
    .getByRole("group", { name: "In the ad" })
    .getByRole("button", { name: /^Cut/ })
    .click()
  await openPanel()
  await expect(
    page.getByRole("textbox", { name: "Cut line: Welcome to LamaLama today." })
  ).toBeVisible()
  await expect(page.getByRole("button", { name: "Go to 0:00.0" })).toBeVisible()

  // The file follows the cuts too.
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "SRT" }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe("App demo.srt")
  const srt = await readFile(await file.path(), "utf8")
  expect(srt).toMatch(/^1\n00:00:00,0\d\d --> .*\nOpen the LamaLama panel\.\n/)
  expect(srt).not.toContain("Welcome")

  // Away without them, back as they were.
  await page.getByRole("switch", { name: "Show subtitles" }).click()
  await expect(subtitles).toHaveCount(0)
  await expect(saved).toBeVisible()
  expect(consoleProblems).toEqual([])
})
