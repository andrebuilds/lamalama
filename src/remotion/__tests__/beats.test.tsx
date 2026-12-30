import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { graphicItemSchema, graphicKinds } from "@/shared/motion/graphics"
import { textAnimations, textItemSchema } from "@/shared/motion/text"

import {
  ScreenGraphics,
  StageGraphics,
  timedGraphics,
} from "../components/Graphics"
import { textColors, TextItemView } from "../components/TextLayer"

const clock = vi.hoisted(() => ({ frame: 0, fps: 30 }))
vi.mock("remotion", async (original) => ({
  ...(await original<typeof import("remotion")>()),
  useCurrentFrame: () => clock.frame,
  useVideoConfig: () => ({ fps: clock.fps, width: 1920, height: 1080 }),
  Sequence: ({ children }: { children: React.ReactNode }) => children,
}))

const fonts = { heading: "Inter", body: "Inter", headingWeight: 700 } as const
const colors = textColors({ kind: "solid", from: "#111111", to: "#111111" }, [])

/** The same moment of a video, at 30 and at 60 frames a second. */
function atBoth(ms: number, view: () => React.ReactNode) {
  return [30, 60].map((fps) => {
    clock.fps = fps
    clock.frame = Math.round((ms / 1000) * fps)
    return renderToStaticMarkup(view())
  })
}

describe("animations at 30 and 60 frames a second", () => {
  beforeEach(() => {
    clock.frame = 0
    clock.fps = 30
  })

  // Coming in, holding, going out.
  const moments = [100, 200, 400, 1500, 2900]

  it.each(textAnimations)(
    "text comes in at the same speed: %s",
    (animation) => {
      const item = textItemSchema.parse({
        id: "text-1",
        atMs: 0,
        durationMs: 3000,
        text: "Ship 40 times {faster|safer}",
        emphasis: "40",
        role: "headline",
        x: 0.5,
        y: 0.5,
        align: "center",
      })
      for (const ms of moments) {
        const [slow, smooth] = atBoth(ms, () => (
          <TextItemView
            item={item}
            animation={animation}
            fonts={fonts}
            colors={colors}
          />
        ))
        expect(smooth).toBe(slow)
      }
    }
  )

  it.each(graphicKinds)("graphics move at the same speed: %s", (kind) => {
    const item = graphicItemSchema.parse({
      id: "graphic-1",
      kind,
      atMs: 0,
      durationMs: 3000,
      text: "Hello",
      secondary: "World",
    })
    for (const ms of moments) {
      const [slow, smooth] = atBoth(ms, () => {
        const items = timedGraphics([item], { parts: [] }, 5000, clock.fps)
        return (
          <>
            <ScreenGraphics
              items={items}
              width={1600}
              height={900}
              stageWidth={1920}
              colors={colors}
              fonts={fonts}
            />
            <StageGraphics
              items={items}
              colors={colors}
              fonts={fonts}
              logoUrl={null}
              brandName="Acme"
              siteLabel="acme.com"
              background="#111111"
              animation="word-rise"
            />
          </>
        )
      })
      expect(smooth).toBe(slow)
    }
  })
})
