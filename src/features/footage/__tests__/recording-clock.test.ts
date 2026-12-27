import { describe, expect, it } from "vitest"

import { recordingClock } from "../lib/recording-clock"

describe("recordingClock", () => {
  it("doesn't count the pauses", () => {
    let time = 1000
    const clock = recordingClock(() => time)
    expect(clock.elapsed()).toBe(0)
    expect(clock.running()).toBe(false)
    clock.start()
    time += 5000
    clock.pause()
    time += 60_000
    clock.pause() // twice is once
    expect(clock.elapsed()).toBe(5000)
    expect(clock.running()).toBe(false)
    clock.resume()
    time += 2000
    expect(clock.elapsed()).toBe(7000)
    clock.pause()
    time += 1000
    clock.resume()
    expect(clock.elapsed()).toBe(7000)
    expect(clock.running()).toBe(true)
  })

  it("starts over for the next take", () => {
    let time = 0
    const clock = recordingClock(() => time)
    clock.start()
    time = 9000
    clock.pause()
    clock.reset()
    expect(clock.elapsed()).toBe(0)
    clock.start()
    time = 10_000
    expect(clock.elapsed()).toBe(1000)
  })
})
