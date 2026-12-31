"use client"

import { useEffect, useRef } from "react"
import { createPortal } from "react-dom"

import {
  dragLlama,
  dropLlama,
  isGrazing,
  liftLlama,
  llamaFrame,
  petLlama,
  sendLlamaHome,
  startLlama,
  stepLlama,
  type Llama,
  type World,
} from "./brain"
import { clips, frameSize, type ClipName } from "./clips"

/** The size the frames were drawn at; `scale` is measured against it. */
const drawn = { width: 540, height: 480 }
/** In a frame: the middle of the body, and the ground under the hooves. */
const body = { x: 335 / drawn.width, y: 470 / drawn.height }
const grass = { width: 140, height: 84 }

export type LlamaSheets = Record<ClipName, HTMLImageElement>

export async function loadLlama(): Promise<LlamaSheets> {
  const sheets = await Promise.all(
    (Object.keys(clips) as ClipName[]).map(async (name) => {
      const image = new Image()
      image.src = `/llama/${name}.webp`
      await image.decode()
      return [name, image] as const
    })
  )
  return Object.fromEntries(sheets) as LlamaSheets
}

const controls =
  "a, button, input, textarea, select, summary, label, video, [role=button], [role=slider], [role=switch], [role=tab], [contenteditable=true], [tabindex]:not([tabindex='-1'])"

/** What can be used under this point, below the llama. */
function controlUnder(x: number, y: number, llama: Element) {
  const below = document
    .elementsFromPoint(x, y)
    .find((element) => !llama.contains(element))
  return below?.closest<HTMLElement>(controls) ?? null
}

/** Where the llama stands: the footer when it's in view, or the window. */
function groundLevel() {
  const footer = document.querySelector("[data-llama-ground]")
  const top = footer?.getBoundingClientRect().top ?? Infinity
  return Math.max(260, Math.min(window.innerHeight, top))
}

const measure = (): World => ({
  width: document.documentElement.clientWidth,
  scale: (window.innerWidth < 640 ? 150 : 200) / drawn.height,
})

/**
 * The llama on the page. The brain says what it does; this draws it and
 * turns the pointer into cuddles and lifts. It also moves when the system
 * asks for less motion: it only comes when it's called, and leaves when told.
 */
export function LlamaStage({
  sheets,
  goingHome,
  onGone,
}: {
  sheets: LlamaSheets
  goingHome: boolean
  onGone: () => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const touch = useRef<HTMLButtonElement>(null)
  const shadow = useRef<HTMLDivElement>(null)
  const tuft = useRef<HTMLDivElement>(null)
  const llama = useRef<Llama | null>(null)
  const gone = useRef(onGone)

  useEffect(() => {
    gone.current = onGone
  }, [onGone])

  useEffect(() => {
    if (goingHome && llama.current) {
      llama.current = sendLlamaHome(llama.current)
    }
  }, [goingHome])

  useEffect(() => {
    const context = canvas.current!.getContext("2d")!
    const box = root.current!
    let world = measure()
    let ground = groundLevel()
    let shown = ""
    let last = performance.now()
    let nextHeart = 0
    let turn = 0 // -1 to 1: the way it's drawn, catching up with `facing`
    let request = 0
    llama.current = startLlama(world, ground + 60)
    turn = llama.current.facing

    const resize = () => {
      world = measure()
    }
    window.addEventListener("resize", resize)

    const heart = () => {
      const mark = document.createElement("span")
      mark.textContent = "♥"
      mark.className =
        "absolute opacity-0 text-pink-500 select-none text-xl leading-none [font-variant-emoji:text]"
      const now = llama.current!
      const s = world.scale
      mark.style.left = `${now.x + now.facing * 95 * s + (Math.random() - 0.5) * 70 * s}px`
      mark.style.top = `${ground - 420 * s}px`
      box.append(mark)
      const drift = (Math.random() - 0.5) * 36
      const flight = mark.animate(
        [
          { opacity: 0, transform: "translate(-50%, 8px) scale(0.5)" },
          {
            opacity: 1,
            transform: "translate(-50%, -8px) scale(1)",
            offset: 0.2,
          },
          {
            opacity: 0,
            transform: `translate(calc(-50% + ${drift}px), -78px) scale(1.1)`,
          },
        ],
        { duration: 1300, easing: "ease-out" }
      )
      flight.onfinish = flight.oncancel = () => mark.remove()
    }

    const draw = (now: Llama) => {
      const { scale } = world
      const width = drawn.width * scale
      const height = drawn.height * scale
      const { clip, frame } = llamaFrame(now)
      const picture = `${clip}/${frame}`
      if (picture !== shown) {
        shown = picture
        const cell = clips[clip]
        context.clearRect(0, 0, frameSize.width, frameSize.height)
        context.drawImage(
          sheets[clip],
          (frame % cell.columns) * cell.width,
          Math.floor(frame / cell.columns) * cell.height,
          cell.width,
          cell.height,
          cell.x,
          cell.y,
          cell.width,
          cell.height
        )
      }
      // The frames look left: mirrored around the body to look right.
      const holder = canvas.current!.parentElement!
      holder.style.width = `${width}px`
      holder.style.height = `${height}px`
      holder.style.transformOrigin = `${body.x * 100}% 100%`
      holder.style.transform = `translate(${now.x - width * body.x}px, ${ground - height * body.y - now.lift}px) scaleX(${-turn})`
      touch.current!.dataset.pose = isGrazing(now) ? "grazing" : "standing"

      const near = Math.max(0.3, 1 - now.lift / 500)
      shadow.current!.style.transform = `translate(${now.x - 100 * scale}px, ${ground - 22 * scale}px) scale(${near})`
      shadow.current!.style.width = `${200 * scale}px`
      shadow.current!.style.height = `${34 * scale}px`
      shadow.current!.style.opacity = String(near)

      const patch = tuft.current!
      patch.hidden = !now.tuft
      if (now.tuft) {
        const size = scale * 1.55
        patch.style.width = `${grass.width * size}px`
        patch.style.height = `${grass.height * size}px`
        patch.style.backgroundSize = "400% 100%"
        patch.style.backgroundPositionX = `${(now.tuft.bites / 3) * 100}%`
        patch.style.transform = `translate(${now.tuft.x - (grass.width * size) / 2}px, ${ground - grass.height * size + 4 * scale}px) scaleY(${now.tuft.grown})`
      }
    }

    const tick = (time: number) => {
      // A tab that was in the background picks up where it was.
      const seconds = Math.min(0.05, Math.max(0, (time - last) / 1000))
      last = time
      ground = groundLevel()
      const now = stepLlama(llama.current!, seconds, world)
      llama.current = now
      box.dataset.mode = now.mode
      turn += (now.facing - turn) * Math.min(1, seconds * 14)
      if (now.mode === "pet" && time > nextHeart) {
        nextHeart = time + 320
        heart()
      }
      draw(now)
      if (now.mode === "gone") gone.current()
      else request = requestAnimationFrame(tick)
    }
    request = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(request)
      window.removeEventListener("resize", resize)
    }
  }, [sheets])

  // Links and buttons it walks in front of keep working: over one of them,
  // the llama lets the pointer through.
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const button = touch.current!
      if (event.pointerType !== "mouse" || event.buttons) return
      const busy = controlUnder(event.clientX, event.clientY, root.current!)
      button.style.pointerEvents = busy ? "none" : "auto"
    }
    window.addEventListener("pointermove", onMove, { passive: true })
    return () => window.removeEventListener("pointermove", onMove)
  }, [])

  const grip = useRef<{
    id: number
    x: number
    y: number
    dx: number
    dy: number
    lifted: boolean
  } | null>(null)
  const skipClick = useRef(false)

  const onPointerDown = (event: React.PointerEvent) => {
    skipClick.current = false
    const now = llama.current
    if (!now || event.button !== 0) return
    if (controlUnder(event.clientX, event.clientY, root.current!)) return
    event.currentTarget.setPointerCapture(event.pointerId)
    grip.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      dx: now.x - event.clientX,
      dy: groundLevel() - now.lift - event.clientY,
      lifted: false,
    }
  }

  const onPointerMove = (event: React.PointerEvent) => {
    const now = llama.current
    if (!now) return
    const held = grip.current
    if (!held || held.id !== event.pointerId) {
      // Stroking it with the mouse.
      if (event.pointerType === "mouse") llama.current = petLlama(now)
      return
    }
    const moved = Math.hypot(event.clientX - held.x, event.clientY - held.y)
    if (!held.lifted && moved > 8) {
      held.lifted = true
      skipClick.current = true
      llama.current = liftLlama(now)
    }
    if (held.lifted) {
      llama.current = dragLlama(
        llama.current!,
        event.clientX + held.dx,
        groundLevel() - (event.clientY + held.dy),
        measure()
      )
    }
  }

  const letGo = () => {
    if (grip.current?.lifted && llama.current) {
      llama.current = dropLlama(llama.current)
    }
    grip.current = null
  }

  const onClick = (event: React.MouseEvent) => {
    if (skipClick.current) return
    // detail 0: pressed from the keyboard, nothing is under it.
    const under =
      event.detail > 0 &&
      controlUnder(event.clientX, event.clientY, root.current!)
    if (under) {
      under.focus()
      under.click()
    } else if (llama.current) {
      llama.current = petLlama(llama.current, 2.6)
    }
  }

  return createPortal(
    <div
      ref={root}
      data-testid="llama"
      className="pointer-events-none fixed inset-0 z-45 overflow-hidden"
    >
      <div
        ref={shadow}
        className="absolute rounded-[50%] bg-[radial-gradient(closest-side,rgb(0_0_0/0.28),transparent)]"
      />
      <div
        ref={tuft}
        hidden
        className="absolute origin-bottom bg-[url(/llama/grass.webp)] bg-no-repeat"
      />
      <div className="absolute rounded-lg has-focus-visible:outline-2 has-focus-visible:outline-ring">
        <canvas
          ref={canvas}
          width={frameSize.width}
          height={frameSize.height}
          className="size-full"
        />
        <button
          ref={touch}
          type="button"
          aria-label="Pet the llama"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={letGo}
          onPointerCancel={letGo}
          onClick={onClick}
          // Its outline: head, neck, back and legs.
          className="pointer-events-auto absolute inset-0 cursor-grab touch-none outline-none active:cursor-grabbing data-[pose=grazing]:[clip-path:polygon(12%_58%,42%_30%,92%_30%,92%_100%,12%_100%)] data-[pose=standing]:[clip-path:polygon(22%_2%,46%_2%,52%_36%,94%_38%,94%_100%,36%_100%,31%_34%,22%_24%)]"
        />
      </div>
    </div>,
    document.body
  )
}
