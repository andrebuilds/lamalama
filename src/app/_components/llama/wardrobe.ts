// What the llama can wear, and fetching the pictures of it.
import { clips, wear, type ClipName, type Item, type WornCells } from "./clips"

export type Outfit = {
  hat: "party-hat" | "cowboy-hat" | "beanie" | null
  glasses: "sunglasses" | "heart-glasses" | null
  neck: "scarf" | "bow-tie" | null
  blanket: boolean
}

export const wardrobe = {
  hat: [
    { value: "party-hat", label: "Party hat" },
    { value: "cowboy-hat", label: "Cowboy hat" },
    { value: "beanie", label: "Beanie" },
  ],
  glasses: [
    { value: "sunglasses", label: "Sunglasses" },
    { value: "heart-glasses", label: "Heart glasses" },
  ],
  neck: [
    { value: "scarf", label: "Scarf" },
    { value: "bow-tie", label: "Bow tie" },
  ],
} as const

export const everyday: Outfit = {
  hat: null,
  glasses: null,
  neck: null,
  blanket: true,
}

let lastWorn = everyday
/** It comes back dressed as it left, for as long as the page is open. */
export const wornLast = () => lastWorn
export const rememberOutfit = (outfit: Outfit) => {
  lastWorn = outfit
}

/** In the order they're drawn: the hat goes on last. */
export const layers = (outfit: Outfit): Item[] =>
  [
    outfit.blanket ? ("blanket" as const) : null,
    outfit.neck,
    outfit.glasses,
    outfit.hat,
  ].filter((item) => item !== null)

const pick = <T>(from: readonly T[], random: () => number) =>
  from[Math.floor(random() * from.length)]!

/** Always something on its head or its nose, and never what it has on. */
export function surpriseOutfit(
  now: Outfit,
  random: () => number = Math.random
): Outfit {
  const before = layers(now).join()
  for (;;) {
    const next = anyOutfit(random)
    if (layers(next).join() !== before) return next
  }
}

function anyOutfit(random: () => number): Outfit {
  const hat = random() < 0.75 ? pick(wardrobe.hat, random).value : null
  return {
    hat,
    glasses:
      hat === null || random() < 0.6
        ? pick(wardrobe.glasses, random).value
        : null,
    neck: random() < 0.7 ? pick(wardrobe.neck, random).value : null,
    blanket: random() < 0.6,
  }
}

const cache = new Map<string, Promise<HTMLImageElement>>()

function picture(path: string) {
  let image = cache.get(path)
  if (!image) {
    image = (async () => {
      const element = new Image()
      element.src = `/llama/${path}.webp`
      await element.decode()
      return element
    })()
    // Asked for again after a failure, it's fetched again.
    image.catch(() => cache.delete(path))
    cache.set(path, image)
  }
  return image
}

/** The pictures that are here, by clip or by item. */
export type Sheets = Partial<Record<ClipName | Item | "ball", HTMLImageElement>>

/** What it does by itself. The rest is fetched when it's asked for. */
const everydayClips = [
  "fall",
  "land",
  "idle",
  "walk",
  "turn",
  "graze-down",
  "graze",
  "pet-in",
  "pet",
] as const satisfies ClipName[]

export type Need = keyof Sheets

export const toCome = (outfit: Outfit): Need[] => [
  ...everydayClips,
  ...layers(outfit),
]

export const toDo = {
  ball: ["ball", "kick"],
  jump: ["jump"],
  dance: ["dance-in", "dance"],
  sleep: ["sleep-in", "sleep"],
} as const satisfies Record<string, Need[]>

export async function fetchSheets(needs: readonly Need[]): Promise<Sheets> {
  const entries = await Promise.all(
    needs.map(
      async (name) =>
        [name, await picture(name in wear ? `wear/${name}` : name)] as const
    )
  )
  return Object.fromEntries(entries)
}

/** One frame of the llama, and what it has on. */
export function drawLlama(
  context: CanvasRenderingContext2D,
  sheets: Sheets,
  outfit: Outfit,
  clip: ClipName,
  frame: number
) {
  const { width, height } = context.canvas
  context.clearRect(0, 0, width, height)
  const put = (
    sheet: HTMLImageElement | undefined,
    top: number,
    columns: number,
    x: number,
    y: number,
    w: number,
    h: number
  ) => {
    if (!sheet) return
    const across = (frame % columns) * w
    const down = top + Math.floor(frame / columns) * h
    context.drawImage(sheet, across, down, w, h, x, y, w, h)
  }
  const cell = clips[clip]
  put(sheets[clip], 0, cell.columns, cell.x, cell.y, cell.width, cell.height)
  for (const item of layers(outfit)) {
    const worn: WornCells = wear[item][clip]
    put(sheets[item], ...worn)
  }
}
