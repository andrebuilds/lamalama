import { randomUUID } from "node:crypto"

import { afterEach, describe, expect, it } from "vitest"

import { deviceName } from "../lib/device-name"

describe("deviceName", () => {
  const chrome = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0"
  const safari = "AppleWebKit/605.1.15 (KHTML, like Gecko)"
  const iPhone = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)"
  it.each([
    [
      `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chrome} Safari/537.36`,
      "Chrome on Windows",
    ],
    [
      `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chrome} Safari/537.36 Edg/143.0.0.0`,
      "Edge on Windows",
    ],
    [
      `${iPhone} ${safari} Version/26.0 Mobile Safari/604.1`,
      "Safari on iPhone",
    ],
    [`${iPhone} ${safari} CriOS/143.0 Mobile Safari/604.1`, "Chrome on iPhone"],
    [
      `Mozilla/5.0 (Linux; Android 16; Pixel 9) ${chrome} Mobile Safari/537.36`,
      "Chrome on Android",
    ],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:145.0) Gecko/20100101 Firefox/145.0",
      "Firefox on Mac",
    ],
    ["something else", "Unknown browser"],
    [null, "Unknown browser"],
  ])("%s", (userAgent, name) => {
    expect(deviceName(userAgent)).toBe(name)
  })
})

describe.runIf(process.env.DATABASE_URL)("signed-in devices", async () => {
  const { db } = await import("@/shared/db")
  const service = await import("../service")
  const userIds: string[] = []

  afterEach(async () => {
    await db.user.deleteMany({ where: { id: { in: userIds.splice(0) } } })
  })

  /** Someone with a session per entry, ending that many minutes from now. */
  async function person(...minutes: number[]) {
    const id = randomUUID()
    userIds.push(id)
    await db.user.create({
      data: { id, name: "Ada", email: `${id}@example.com` },
    })
    const sessions: string[] = []
    for (const left of minutes) {
      const session = await db.session.create({
        data: {
          id: randomUUID(),
          token: randomUUID(),
          userId: id,
          expiresAt: new Date(Date.now() + left * 60_000),
        },
      })
      sessions.push(session.id)
    }
    return { id, sessions }
  }

  const idsOf = async (userId: string) =>
    (await service.listDevices(userId)).map(({ id }) => id)

  it("lists only the person's own, and not the expired ones", async () => {
    const ada = await person(60, -1)
    await person(60)
    const devices = await service.listDevices(ada.id)
    expect(devices.map(({ id }) => id)).toEqual([ada.sessions[0]])
    // The token is the key to the account: it never leaves the server.
    expect(devices[0]).not.toHaveProperty("token")
  })

  it("signs out one device, never somebody else's", async () => {
    const ada = await person(60, 60)
    const bob = await person(60)
    await service.signOutDevice(ada.id, bob.sessions[0]!)
    expect(await idsOf(bob.id)).toEqual(bob.sessions)
    await service.signOutDevice(ada.id, ada.sessions[1]!)
    expect(await idsOf(ada.id)).toEqual([ada.sessions[0]])
  })

  it("signs out every device but this one", async () => {
    const ada = await person(60, 60, 60)
    await service.signOutOtherDevices(ada.id, ada.sessions[1]!)
    expect(await idsOf(ada.id)).toEqual([ada.sessions[1]])
  })
})
