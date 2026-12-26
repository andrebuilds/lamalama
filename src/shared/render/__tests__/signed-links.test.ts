import { describe, expect, it } from "vitest"

import { withoutSignedLinks } from "../signed-links"

describe("withoutSignedLinks", () => {
  it("drops the signature of a storage link", () => {
    const text = withoutSignedLinks(
      "GET https://s3.example.com/a/video.mp4?X-Amz-Credential=key&X-Amz-Signature=abc123&x-id=GetObject failed"
    )
    expect(text).toBe("GET https://s3.example.com/a/video.mp4?[signed] failed")
  })

  it("drops it inside the renderer's proxy links", () => {
    const text = withoutSignedLinks(
      "[http://localhost:3000/proxy?src=https%3A%2F%2Fs3.example.com%2Fvideo.mp4%3FX-Amz-Credential%3Dkey%26X-Amz-Signature%3Dabc123&time=25.7] Failed to load"
    )
    expect(text).not.toMatch(/key|abc123/)
    expect(text).toContain("video.mp4")
    expect(text).toContain("Failed to load")
  })

  it("drops a link cut in half by the length limit", () => {
    expect(
      withoutSignedLinks("X-Amz-Date=1&X-Amz-Signature=abc123 failed")
    ).toBe("[signed] failed")
  })

  it("keeps the rest", () => {
    const text = "Error: Compositor exited with signal SIGKILL"
    expect(withoutSignedLinks(text)).toBe(text)
  })
})
