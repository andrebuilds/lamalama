import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectNoViolations } from "./helpers/axe"
import { createKitByHand } from "./helpers/brand-kits"

const hasStorage = Boolean(process.env.NEON_BRANCH || process.env.STORAGE_TESTS)

// A microphone that beeps once a second and a camera with a test picture,
// allowed without a prompt.
test.use({
  launchOptions: {
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  },
})
test.skip(({ isMobile }) => isMobile, "Phones can't record their screen")

type Fakes = { mic?: MediaStream; camera?: MediaStream }
type Options = {
  /** Why the browser refuses the microphone or camera. */
  micError?: string
  cameraError?: string
  /** What the person shares. */
  surface?: "browser" | "monitor"
}

/** Headless browsers can't share a screen: an animated canvas stands in. */
async function openRecorder(page: Page, options: Options = {}) {
  await page.addInitScript(({ micError, cameraError, surface }) => {
    const fakes = window as unknown as Fakes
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
      const stream = canvas.captureStream(30)
      const [track] = stream.getVideoTracks()
      const settings = track!.getSettings.bind(track)
      track!.getSettings = () => ({ ...settings(), displaySurface: surface })
      return stream
    }
    const getUserMedia = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices
    )
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const kind = constraints?.video ? "camera" : "mic"
      const refused = kind === "camera" ? cameraError : micError
      if (refused) throw new DOMException("no", refused)
      return (fakes[kind] = await getUserMedia(constraints))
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

async function turnOnCamera(page: Page) {
  await page.getByRole("combobox", { name: "Camera" }).click()
  await page.getByRole("option", { name: "Default camera" }).click()
}

/** The loudest sample of the recording being reviewed; null without sound. */
const loudness = (page: Page) =>
  page.getByLabel("Your recording").evaluate(async (element) => {
    const video = element as HTMLVideoElement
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
  ).toContainText("Default: Fake")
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
  await expect(page.getByLabel("Your recording")).toBeVisible()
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

test("notices a headset plugged in before the take", async ({
  page,
  signedInUser: _user,
}) => {
  const dialog = await openRecorder(page)
  await turnOnMicrophone(page)
  const picker = dialog.getByRole("combobox", { name: "Microphone" })
  await expect(picker).toContainText("Default: Fake")
  await page.evaluate(() => {
    const { mediaDevices } = navigator
    const list = mediaDevices.enumerateDevices.bind(mediaDevices)
    mediaDevices.enumerateDevices = async () => [
      ...(await list()),
      {
        kind: "audioinput",
        deviceId: "headset",
        groupId: "headset",
        label: "Headset (Bluetooth)",
        toJSON: () => ({}),
      },
    ]
    mediaDevices.dispatchEvent(new Event("devicechange"))
  })
  await expect(picker).toBeEnabled()
  await picker.click()
  await expect(
    page.getByRole("option", { name: "Headset (Bluetooth)" })
  ).toBeVisible()
})

/** A video's real length: recordings carry none in their header. */
const lengthOf = (page: Page, label: string) =>
  page
    .getByRole("dialog")
    .getByLabel(label)
    .evaluate(async (element) => {
      const probe = document.createElement("video")
      probe.src = (element as HTMLVideoElement).src
      await new Promise((resolve) => (probe.onloadedmetadata = resolve))
      probe.currentTime = 1e6
      await new Promise((resolve) => (probe.onseeked = resolve))
      return probe.currentTime
    })

test("records the camera in step with the screen, without the pause", async ({
  page,
  signedInUser: _user,
  consoleProblems,
}) => {
  const dialog = await openRecorder(page, { surface: "browser" })
  await turnOnCamera(page)
  await expect(dialog.getByLabel("Your camera")).toBeVisible()
  // The camera in use, by name.
  await expect(dialog.getByRole("combobox", { name: "Camera" })).toContainText(
    /Default: fake/i
  )
  await dialog.getByRole("button", { name: "Start recording" }).click()

  const time = dialog.getByLabel("Time recorded")
  await expect(time).toHaveText("0:02")
  await dialog.getByRole("button", { name: "Pause recording" }).click()
  await expect(dialog.getByText("Paused", { exact: true })).toBeVisible()
  await expect(
    dialog.getByRole("button", { name: /Mark moment/ })
  ).toBeDisabled()
  await page.waitForTimeout(3000)
  await expect(time).toHaveText("0:02")
  await dialog.getByRole("button", { name: "Resume recording" }).click()
  await expect(time).toHaveText("0:04")
  await dialog.getByRole("button", { name: "Stop" }).click()

  await expect(
    dialog.getByRole("button", { name: "Upload recording" })
  ).toBeVisible()
  const screen = await lengthOf(page, "Your recording")
  const camera = await lengthOf(page, "Your camera")
  // 4 seconds and a bit: the 3 spent paused are in neither.
  expect(screen).toBeGreaterThan(3.5)
  expect(screen).toBeLessThan(5.5)
  expect(Math.abs(screen - camera)).toBeLessThan(0.3)
  expect(
    await page.evaluate(
      () => (window as unknown as Fakes).camera!.getTracks()[0]!.readyState
    )
  ).toBe("ended")
  expect(consoleProblems).toEqual([])
})

test("hides the camera's preview while the whole screen is shared", async ({
  page,
  signedInUser: _user,
}) => {
  const dialog = await openRecorder(page, { surface: "monitor" })
  await turnOnCamera(page)
  await expect(dialog.getByLabel("Your camera")).toBeVisible()
  await dialog.getByRole("button", { name: "Start recording" }).click()
  await expect(dialog.getByRole("button", { name: "Stop" })).toBeVisible()
  await expect(dialog.getByLabel("Your camera")).toHaveCount(0)
})

test("goes on without the camera when it's blocked or unplugged", async ({
  page,
  signedInUser: _user,
}) => {
  const dialog = await openRecorder(page, { surface: "browser" })
  await turnOnCamera(page)
  await dialog.getByRole("button", { name: "Start recording" }).click()
  await expect(dialog.getByLabel("Time recorded")).toHaveText("0:02")
  await page.evaluate(() => {
    const [track] = (window as unknown as Fakes).camera!.getTracks()
    track!.stop()
    track!.dispatchEvent(new Event("ended"))
  })
  await expect(dialog.getByRole("alert")).toContainText("Camera disconnected")
  await expect(dialog.getByLabel("Time recorded")).toHaveText("0:04")
  await dialog.getByRole("button", { name: "Stop" }).click()
  await expect(
    dialog.getByRole("button", { name: "Upload recording" })
  ).toBeVisible()
  expect(await lengthOf(page, "Your recording")).toBeGreaterThan(3.5)
})

test("puts the camera in a corner of the clip, to move or hide", async ({
  page,
  signedInUser: _user,
  consoleProblems,
}) => {
  test.skip(!hasStorage, "Needs a bucket (NEON_BRANCH or STORAGE_TESTS)")
  test.setTimeout(150_000)
  const dialog = await openRecorder(page, { surface: "browser" })
  await turnOnCamera(page)
  await dialog.getByRole("button", { name: "Start recording" }).click()
  await expect(dialog.getByLabel("Time recorded")).toHaveText("0:06", {
    timeout: 15_000,
  })
  await dialog.getByRole("button", { name: "Stop" }).click()
  await dialog.getByLabel("Name").fill("With my face")
  await dialog.getByRole("button", { name: "Upload recording" }).click()
  await expect(page.getByText("Recording uploaded")).toBeVisible({
    timeout: 30_000,
  })
  const card = page.getByRole("listitem").filter({ hasText: "With my face" })
  await expect(card.getByText("Ready")).toBeVisible({ timeout: 60_000 })
  await card.getByRole("link", { name: "With my face" }).click()

  const bubble = page.getByTestId("webcam-bubble")
  const saved = page.getByText("Saved", { exact: true })
  await expect(bubble).toBeVisible()
  await page
    .getByRole("tablist", { name: "Editor tools" })
    .getByRole("tab", { name: "Webcam" })
    .click()
  await expectNoViolations(page)

  const left = async () => (await bubble.boundingBox())!.x
  const before = await left()
  await page.getByRole("button", { name: "Bottom left" }).click()
  await expect.poll(left).toBeLessThan(before - 100)
  await page.getByRole("button", { name: "Rounded" }).click()
  await page.getByRole("button", { name: "Hide from the playhead" }).click()
  await expect(bubble).toHaveCSS("opacity", "0")
  await expect(saved).toBeVisible()

  // Kept after a reload, until it's shown again.
  await page.reload()
  await expect(bubble).toHaveCSS("opacity", "0")
  await page.getByRole("tab", { name: "Webcam" }).click()
  await page.getByRole("button", { name: /^Show the webcam again/ }).click()
  await expect(bubble).toHaveCSS("opacity", "1")
  await page.getByRole("switch", { name: "Show the webcam" }).click()
  await expect(bubble).toHaveCount(0)
  expect(consoleProblems).toEqual([])
})
