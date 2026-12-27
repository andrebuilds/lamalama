import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { createKitByHand } from "./helpers/brand-kits"

// A microphone that beeps once a second, allowed without a prompt.
test.use({
  launchOptions: {
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  },
})
test.skip(({ isMobile }) => isMobile, "Phones can't record their screen")

type Fakes = { mic?: MediaStream; micError?: string }

/** Headless browsers can't share a screen: an animated canvas stands in. */
async function openRecorder(page: Page, options: { micError?: string } = {}) {
  await page.addInitScript(({ micError }) => {
    const fakes = window as unknown as Fakes
    fakes.micError = micError
    navigator.mediaDevices.getDisplayMedia = async () => {
      const canvas = document.createElement("canvas")
      canvas.width = 640
      canvas.height = 360
      const context = canvas.getContext("2d")!
      let n = 0
      setInterval(() => {
        context.fillStyle = `hsl(${n++ % 360} 80% 50%)`
        context.fillRect(0, 0, 640, 360)
      }, 50)
      return canvas.captureStream(30)
    }
    const getUserMedia = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices
    )
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      if (fakes.micError) throw new DOMException("no", fakes.micError)
      return (fakes.mic = await getUserMedia(constraints))
    }
  }, options)
  await createKitByHand(page)
  await page.getByRole("tab", { name: "Footage" }).click()
  await page.getByRole("button", { name: "Record your screen" }).click()
  return page.getByRole("dialog", { name: "Record your screen" })
}

async function turnOnMicrophone(page: Page) {
  await page.getByRole("combobox", { name: "Microphone" }).click()
  await page.getByRole("option", { name: "Default microphone" }).click()
}

/** The loudest sample of the recording being reviewed; null without sound. */
const loudness = (page: Page) =>
  page.locator("video").evaluate(async (video: HTMLVideoElement) => {
    const file = await (await fetch(video.src)).arrayBuffer()
    const sound = await new AudioContext()
      .decodeAudioData(file)
      .catch(() => null)
    return (
      sound &&
      sound
        .getChannelData(0)
        .reduce((loudest, value) => Math.max(loudest, Math.abs(value)), 0)
    )
  })

test("records the voice, shows it's heard, then lets go of the microphone", async ({
  page,
  signedInUser: _user,
  consoleProblems,
}) => {
  const dialog = await openRecorder(page)
  await turnOnMicrophone(page)
  const bar = dialog.getByTestId("mic-level").locator("span")
  await expect
    .poll(async () => (await bar.boundingBox())?.width ?? 0, {
      intervals: [20],
    })
    .toBeGreaterThan(20)

  await dialog.getByRole("button", { name: "Start recording" }).click()
  await expect(dialog.getByLabel("Microphone on")).toBeVisible()
  await page.waitForTimeout(2500)
  await dialog.getByRole("button", { name: "Stop" }).click()

  await expect(
    dialog.getByRole("button", { name: "Upload recording" })
  ).toBeVisible()
  expect(await loudness(page)).toBeGreaterThan(0.05)
  expect(
    await page.evaluate(
      () => (window as unknown as Fakes).mic!.getTracks()[0]!.readyState
    )
  ).toBe("ended")

  // Remembered for the next take, and gone from the browser once it's off.
  await dialog.getByRole("button", { name: "Record again" }).click()
  await expect(
    dialog.getByRole("combobox", { name: "Microphone" })
  ).toContainText("Default microphone")
  expect(consoleProblems).toEqual([])
})

test("records without sound while the microphone is off", async ({
  page,
  signedInUser: _user,
}) => {
  const dialog = await openRecorder(page)
  await expect(
    dialog.getByRole("combobox", { name: "Microphone" })
  ).toContainText("Off")
  await dialog.getByRole("button", { name: "Start recording" }).click()
  await page.waitForTimeout(4500)
  await dialog.getByRole("button", { name: "Stop" }).click()
  await expect(page.locator("video")).toBeVisible()
  expect(await loudness(page)).toBeNull()
})

test("explains a blocked microphone and still records", async ({
  page,
  signedInUser: _user,
}) => {
  const dialog = await openRecorder(page, { micError: "NotAllowedError" })
  await turnOnMicrophone(page)
  await expect(dialog.getByRole("alert")).toContainText(
    "Your browser blocked the microphone"
  )
  await expect(
    dialog.getByRole("combobox", { name: "Microphone" })
  ).toContainText("Off")
  await dialog.getByRole("button", { name: "Start recording" }).click()
  await expect(dialog.getByRole("button", { name: "Stop" })).toBeVisible()
})

test("goes on recording when the microphone is unplugged", async ({
  page,
  signedInUser: _user,
}) => {
  const dialog = await openRecorder(page)
  await turnOnMicrophone(page)
  await dialog.getByRole("button", { name: "Start recording" }).click()
  await expect(dialog.getByLabel("Microphone on")).toBeVisible()
  await page.waitForTimeout(1500)
  await page.evaluate(() => {
    const [track] = (window as unknown as Fakes).mic!.getTracks()
    track!.stop()
    // Browsers only announce it when the device itself goes away.
    track!.dispatchEvent(new Event("ended"))
  })
  await expect(dialog.getByRole("alert")).toContainText(
    "Microphone disconnected"
  )
  await page.waitForTimeout(1500)
  await dialog.getByRole("button", { name: "Stop" }).click()
  await expect(
    dialog.getByRole("button", { name: "Upload recording" })
  ).toBeVisible()
  // The whole take, not only the part with a voice.
  expect(await loudness(page)).toBeGreaterThan(0.05)
})
