"use client"

import Image from "next/image"
import { usePathname } from "next/navigation"

type Llama = {
  src: string
  width: number
  height: number
  sizes: string
  className: string
}

const peek = "pointer-events-none absolute top-0 hidden select-none lg:block"
const stand =
  "pointer-events-none absolute bottom-0 hidden select-none lg:block"

/**
 * Every artwork has transparent margins; exact translates (measured on
 * the alpha channel) glue the art to the header border and put the feet
 * on the footer line.
 */
const llamas = {
  // Touches its canvas top edge, so top-0 glues the neck to the header.
  heroPeek: {
    src: "/11-hero-llama-navbar-looking-at-h1.png",
    width: 460,
    height: 500,
    sizes: "230px",
    className: `${peek} right-10 w-44 xl:right-24 xl:w-52`,
  },
  // 7.1% below the feet, plus wide side gutters.
  footerLeft: {
    src: "/04-single-curious.png",
    width: 640,
    height: 640,
    sizes: "320px",
    className: `${stand} left-0 w-64 -translate-x-[22%] translate-y-[7.1%] xl:w-80`,
  },
  // 10.3% below the feet, plus wide side gutters.
  footerRight: {
    src: "/06-pair-side-by-side.png",
    width: 768,
    height: 768,
    sizes: "384px",
    className: `${stand} right-0 w-72 translate-x-[14%] translate-y-[10.3%] xl:w-96`,
  },
  // Touches the top edge, 7.6% margin on the right.
  helpPeek: {
    src: "/help-center-navbar.png",
    width: 2304,
    height: 1536,
    sizes: "448px",
    className: `${peek} right-10 w-[24rem] translate-x-[7.6%] xl:right-24 xl:w-[28rem]`,
  },
  // 5.6% below the feet, 17% gutters on each side.
  helpFooterRight: {
    src: "/help-center-footer-destra.png",
    width: 1920,
    height: 1920,
    sizes: "304px",
    className: `${stand} right-0 w-[15rem] translate-x-[15%] translate-y-[5.6%] xl:w-[19rem]`,
  },
  // Touches the top edge, 5.5% margin on the right.
  changelogPeek: {
    src: "/changelog-navbar.png",
    width: 2304,
    height: 1536,
    sizes: "416px",
    className: `${peek} right-10 w-[24rem] translate-x-[5.5%] xl:right-24 xl:w-[26rem]`,
  },
  // 2.9% below the feet, 28% gutter on the left. Faces right, into the page.
  changelogFooterLeft: {
    src: "/lamalama-changelog-destra.png",
    width: 2176,
    height: 1632,
    sizes: "384px",
    className: `${stand} left-0 w-[20rem] -translate-x-[26%] translate-y-[2.9%] xl:w-[24rem]`,
  },
} satisfies Record<string, Llama>

/** Pages with their own llamas; every other page gets the default cast. */
const castByPath: Record<string, Llama[]> = {
  "/help": [llamas.helpPeek, llamas.helpFooterRight],
  "/changelog": [llamas.changelogPeek, llamas.changelogFooterLeft],
}
const defaultCast = [llamas.heroPeek, llamas.footerLeft, llamas.footerRight]

/**
 * The marketing pages' decorative llamas: one peeking down from under the
 * navbar, and some resting on the footer line. Large screens only.
 */
export function MarketingLlamas() {
  const cast = castByPath[usePathname()] ?? defaultCast

  return cast.map((llama) => (
    <Image
      key={llama.src}
      src={llama.src}
      alt=""
      aria-hidden
      priority
      width={llama.width}
      height={llama.height}
      sizes={llama.sizes}
      className={llama.className}
    />
  ))
}
