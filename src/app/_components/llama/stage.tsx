"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"

import { ContextMenu, ContextMenuTrigger } from "@/shared/ui/context-menu"
import { toast } from "@/shared/ui/toast"

import {
  ballSize,
  dragBall,
  kickBall,
  stepBall,
  throwBall,
  tossBall,
  type Ball,
} from "./ball"
import {
  askLlama,
  dragLlama,
  dropLlama,
  hasKicked,
  isGrazing,
  isLying,
  liftLlama,
  llamaFrame,
  petLlama,
  sendLlamaHome,
  startLlama,
  stepLlama,
  strokeLlama,
  type Llama,
  type World,
} from "./brain"
import { frameSize } from "./clips"
import { LlamaMenu, type Trick } from "./llama-menu"
import {
  drawLlama,
  fetchSheets,
  layers,
  rememberOutfit,
  toDo,
  wornLast,
  type Need,
  type Outfit,
  type Sheets,
} from "./wardrobe"

/** The size the frames were drawn at; `scale` is measured against it. */
const drawn = { width: 540, height: 480 }
/** In a frame: the point it turns on, and the ground under the hooves. */
const body = { x: 340 / drawn.width, y: 470 / drawn.height }
const grass = { width: 140, height: 84 }
/** Its pictures: one turn, in a sheet. */
const ballTurn = { frames: 24, columns: 6, rows: 4 }

const hints = {
  mouse: "Right-click me!",
  touch: "Press and hold me!",
  keys: "Press ↓ for more",
} as const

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
  // As tall as the llamas drawn on the home page, where they fit.
  scale:
    (window.innerWidth < 640 ? 200 : window.innerWidth < 1024 ? 240 : 280) /
    drawn.height,
})

/** Something small that floats up from it: a heart, a note, a snore. */
function floatUp(
  box: HTMLElement,
  text: string,
  look: string,
  x: number,
  y: number
) {
  const mark = document.createElement("span")
  mark.textContent = text
  mark.className = `absolute opacity-0 select-none text-xl leading-none [font-variant-emoji:text] ${look}`
  mark.style.left = `${x}px`
  mark.style.top = `${y}px`
  box.append(mark)
  const drift = (Math.random() - 0.5) * 36
  const flight = mark.animate(
    [
      { opacity: 0, transform: "translate(-50%, 8px) scale(0.5)" },
      { opacity: 1, transform: "translate(-50%, -8px) scale(1)", offset: 0.2 },
      {
        opacity: 0,
        transform: `translate(calc(-50% + ${drift}px), -78px) scale(1.1)`,
      },
    ],
    { duration: 1300, easing: "ease-out" }
  )
  flight.onfinish = flight.oncancel = () => mark.remove()
}

/** What floats up from it, how often, and from where: ahead, and up. */
const floats = {
  pet: { marks: ["♥"], look: "text-pink-500", every: 320, at: [95, 420] },
  dance: {
    marks: ["♪", "♫"],
    look: "text-violet-500",
    every: 420,
    at: [80, 430],
  },
  sleep: {
    marks: ["z", "Z"],
    look: "font-semibold text-muted-foreground",
    every: 900,
    at: [215, 170],
  },
} as const

type Grip = {
  id: number
  x: number
  y: number
  dx: number
  dy: number
  lifted: boolean
}

/**
 * The llama on the page. The brain says what it does; this draws it, and
 * turns the pointer into cuddles, lifts and throws of the ball. It also moves
 * when the system asks for less motion: it only comes when it's called, and
 * leaves when told.
 */
export function LlamaStage({
  sheets: arrived,
  goingHome,
  onSendHome,
  onGone,
}: {
  sheets: Sheets
  goingHome: boolean
  onSendHome: () => void
  onGone: () => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const touch = useRef<HTMLButtonElement>(null)
  const shadow = useRef<HTMLDivElement>(null)
  const tuft = useRef<HTMLDivElement>(null)
  const toy = useRef<HTMLButtonElement>(null)
  const toyShadow = useRef<HTMLDivElement>(null)
  const bubble = useRef<HTMLDivElement>(null)

  const llama = useRef<Llama | null>(null)
  const ball = useRef<Ball | null>(null)
  const sheets = useRef<Sheets>(arrived)
  const worn = useRef<Outfit>(wornLast())
  const waiting = useRef(false)
  const wantsBall = useRef(false)
  const gone = useRef(onGone)

  const [outfit, setOutfit] = useState<Outfit>(wornLast)
  const [hasBall, setHasBall] = useState(false)
  const [asleep, setAsleep] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  // It says so when it arrives; then, whenever you come near.
  const [hint, setHint] = useState<keyof typeof hints | null>(null)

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
    let nextFloat = 0
    let request = 0
    let hello: ReturnType<typeof setTimeout> | undefined
    let greeted = false
    llama.current = startLlama(world, ground + 60)

    const resize = () => {
      world = measure()
    }
    window.addEventListener("resize", resize)

    const draw = (now: Llama) => {
      const { scale } = world
      const width = drawn.width * scale
      const height = drawn.height * scale
      const { clip, frame } = llamaFrame(now)
      const picture = `${clip}/${frame}/${layers(worn.current).join()}`
      if (picture !== shown) {
        shown = picture
        drawLlama(context, sheets.current, worn.current, clip, frame)
      }
      // The frames look left: mirrored around the body to look right.
      const holder = canvas.current!.parentElement!
      holder.style.width = `${width}px`
      holder.style.height = `${height}px`
      holder.style.transformOrigin = `${body.x * 100}% 100%`
      holder.style.transform = `translate(${now.x - width * body.x}px, ${ground - height * body.y - now.lift}px) scaleX(${-now.facing})`
      touch.current!.dataset.pose = isGrazing(now)
        ? "grazing"
        : isLying(now)
          ? "lying"
          : "standing"

      const near = Math.max(0.3, 1 - now.lift / 500)
      shadow.current!.style.transform = `translate(${now.x - 115 * scale}px, ${ground - 22 * scale}px) scale(${near})`
      shadow.current!.style.width = `${230 * scale}px`
      shadow.current!.style.height = `${34 * scale}px`
      shadow.current!.style.opacity = String(near)

      // Over its head, and never out of the window.
      const say = bubble.current!
      const half = say.offsetWidth / 2 + 8
      const head = now.x + now.facing * 90 * scale
      const top = isLying(now) || isGrazing(now) ? 300 : 475
      say.style.transform = `translate(-50%, -100%) translate(${Math.min(world.width - half, Math.max(half, head))}px, ${Math.max(40, ground - top * scale - now.lift)}px)`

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

    const drawBall = (now: Ball | null) => {
      const button = toy.current!
      const under = toyShadow.current!
      button.hidden = under.hidden = !now
      if (!now) return
      const size = ballSize * world.scale
      const { frames, columns, rows } = ballTurn
      const turn = now.turned - Math.floor(now.turned)
      const frame = Math.floor(turn * frames) % frames
      button.style.width = button.style.height = `${size}px`
      button.style.transform = `translate(${now.x - size / 2}px, ${ground - size - now.lift + 4 * world.scale}px)`
      button.style.backgroundPosition = `${((frame % columns) / (columns - 1)) * 100}% ${(Math.floor(frame / columns) / (rows - 1)) * 100}%`
      const near = Math.max(0.25, 1 - now.lift / 400)
      under.style.width = `${size * 0.9}px`
      under.style.height = `${size * 0.2}px`
      under.style.transform = `translate(${now.x - size * 0.45}px, ${ground - size * 0.12}px) scale(${near})`
      under.style.opacity = String(near)
    }

    const tick = (time: number) => {
      // A tab that was in the background picks up where it was.
      const seconds = Math.min(0.05, Math.max(0, (time - last) / 1000))
      last = time
      ground = groundLevel()
      const before = llama.current!
      const here = { ...world, ball: ball.current, waiting: waiting.current }
      const now = stepLlama(before, seconds, here)
      if (ball.current) {
        const rolled = stepBall(ball.current, seconds, world)
        ball.current = hasKicked(before, now, here)
          ? kickBall(rolled, now.facing, world)
          : rolled
      }
      llama.current = now
      if (now.mode !== before.mode) setAsleep(isLying(now))
      if (now.mode === "idle" && !greeted) {
        greeted = true
        setHint(matchMedia("(hover: hover)").matches ? "mouse" : "touch")
        hello = setTimeout(() => setHint(null), 4500)
      }
      box.dataset.mode = now.mode
      const float =
        now.mode === "pet" || now.mode === "dance" || now.mode === "sleep"
          ? floats[now.mode]
          : null
      if (float && time > nextFloat) {
        nextFloat = time + float.every
        const [ahead, up] = float.at
        floatUp(
          box,
          float.marks[Math.floor(Math.random() * float.marks.length)]!,
          float.look,
          now.x +
            (now.facing * ahead + (Math.random() - 0.5) * 70) * world.scale,
          ground - up * world.scale
        )
      }
      draw(now)
      drawBall(ball.current)
      if (now.mode === "gone") gone.current()
      else request = requestAnimationFrame(tick)
    }
    request = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(request)
      clearTimeout(hello)
      window.removeEventListener("resize", resize)
    }
  }, [])

  // Links and buttons it walks in front of keep working: over one of them,
  // the llama and its ball let the pointer through.
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.buttons) return
      const busy = controlUnder(event.clientX, event.clientY, root.current!)
      for (const button of [touch.current!, toy.current!]) {
        button.style.pointerEvents = busy ? "none" : "auto"
      }
    }
    window.addEventListener("pointermove", onMove, { passive: true })
    return () => window.removeEventListener("pointermove", onMove)
  }, [])

  /** Fetches the pictures it takes, then does it. */
  const withSheets = async (
    needs: readonly Need[],
    then: () => void,
    otherwise?: () => void
  ) => {
    try {
      const fetched = await fetchSheets(needs)
      if (!root.current) return
      sheets.current = { ...sheets.current, ...fetched }
      then()
    } catch {
      otherwise?.()
      toast.add({
        type: "error",
        title: "That didn't reach the llama. Try again.",
      })
    }
  }

  const chosen = useRef(outfit)
  const wear = (next: Outfit) => {
    chosen.current = next
    setOutfit(next)
    void withSheets(
      layers(next),
      () => {
        // Something else has been picked since.
        if (chosen.current !== next) return
        worn.current = next
        rememberOutfit(next)
      },
      () => {
        chosen.current = worn.current
        setOutfit(worn.current)
      }
    )
  }

  const doTrick = (trick: Trick) => {
    if (trick === "wake") {
      if (llama.current) llama.current = askLlama(llama.current, "wake")
      return
    }
    void withSheets(toDo[trick], () => {
      if (llama.current) llama.current = askLlama(llama.current, trick)
    })
  }

  const giveBall = (give: boolean) => {
    wantsBall.current = give
    setHasBall(give)
    if (!give) {
      ball.current = null
      return
    }
    const drop = () => {
      const now = llama.current
      if (!now || !wantsBall.current) return
      // From above, on the side with more room.
      const { width, scale } = measure()
      const side = now.x < width / 2 ? 1 : -1
      ball.current = tossBall(now.x + side * 330 * scale, 640 * scale)
      llama.current = askLlama(now, "play")
    }
    void withSheets(toDo.ball, drop, () => setHasBall(false))
  }

  const grip = useRef<Grip | null>(null)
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
      if (event.pointerType === "mouse") llama.current = strokeLlama(now)
      return
    }
    const moved = Math.hypot(event.clientX - held.x, event.clientY - held.y)
    if (!held.lifted && moved > 8) {
      held.lifted = true
      skipClick.current = true
      setHint(null)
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

  // The menu key and Shift+F10 aren't on every keyboard; the arrow is.
  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowDown") return
    event.preventDefault()
    const at = event.currentTarget.getBoundingClientRect()
    event.currentTarget.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: at.left + at.width / 2,
        clientY: at.top + at.height / 3,
      })
    )
  }

  const beside = () => {
    const { scale } = measure()
    const now = llama.current
    const ground = groundLevel()
    return new DOMRect(
      (now?.x ?? 0) - 165 * scale,
      ground - 460 * scale - (now?.lift ?? 0),
      330 * scale,
      460 * scale
    )
  }

  const onMenu = (open: boolean) => {
    setMenuOpen(open)
    waiting.current = open
    if (open) {
      // A long press isn't a cuddle, nor the start of a lift.
      grip.current = null
      skipClick.current = true
      setHint(null)
    }
  }

  /** The hand on the ball, and how fast it has been going. */
  const hand = useRef<(Grip & { t: number; vx: number; vy: number }) | null>(
    null
  )

  /** Thrown: it goes after it, unless it's in the middle of a trick. */
  const fetchIt = () => {
    const now = llama.current
    if (now && !now.wish) llama.current = askLlama(now, "play")
  }

  const onBallDown = (event: React.PointerEvent) => {
    const now = ball.current
    if (!now || event.button !== 0) return
    if (controlUnder(event.clientX, event.clientY, root.current!)) return
    event.currentTarget.setPointerCapture(event.pointerId)
    hand.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      dx: now.x - event.clientX,
      dy: groundLevel() - now.lift - event.clientY,
      lifted: true,
      t: event.timeStamp,
      vx: 0,
      vy: 0,
    }
    ball.current = dragBall(now, now.x, now.lift, measure())
  }

  const onBallMove = (event: React.PointerEvent) => {
    const now = ball.current
    const held = hand.current
    if (!now || !held || held.id !== event.pointerId) return
    const seconds = Math.max(0.001, (event.timeStamp - held.t) / 1000)
    const blend = Math.min(1, seconds * 18)
    held.vx += ((event.clientX - held.x) / seconds - held.vx) * blend
    held.vy += ((held.y - event.clientY) / seconds - held.vy) * blend
    held.x = event.clientX
    held.y = event.clientY
    held.t = event.timeStamp
    ball.current = dragBall(
      now,
      event.clientX + held.dx,
      groundLevel() - (event.clientY + held.dy),
      measure()
    )
  }

  const onBallUp = (event: React.PointerEvent) => {
    const held = hand.current
    hand.current = null
    if (!held || !ball.current) return
    // Held still before letting go: it just drops.
    const still = event.timeStamp - held.t > 90
    ball.current = throwBall(
      ball.current,
      still ? 0 : held.vx,
      still ? 0 : held.vy
    )
    fetchIt()
  }

  const onBallClick = (event: React.MouseEvent) => {
    if (event.detail > 0 || !ball.current) return
    // From the keyboard: a throw to the side with more room.
    const { width, scale } = measure()
    const side = ball.current.x < width / 2 ? 1 : -1
    ball.current = throwBall(ball.current, side * 700 * scale, 1300 * scale)
    fetchIt()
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
        ref={toyShadow}
        hidden
        className="absolute rounded-[50%] bg-[radial-gradient(closest-side,rgb(0_0_0/0.28),transparent)]"
      />
      <div
        ref={tuft}
        hidden
        className="absolute origin-bottom bg-[url(/llama/grass.webp)] bg-no-repeat"
      />
      <ContextMenu open={menuOpen} onOpenChange={onMenu}>
        <div className="absolute rounded-lg has-focus-visible:outline-2 has-focus-visible:outline-ring">
          <canvas
            ref={canvas}
            width={frameSize.width}
            height={frameSize.height}
            className="size-full"
          />
          <ContextMenuTrigger
            render={
              <button
                ref={touch}
                type="button"
                aria-label="Pet the llama"
                aria-haspopup="menu"
                aria-describedby="llama-hint"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={letGo}
                onPointerCancel={letGo}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") setHint("mouse")
                }}
                onPointerLeave={() => setHint(null)}
                onFocus={(event) => {
                  if (event.currentTarget.matches(":focus-visible")) {
                    setHint("keys")
                  }
                }}
                onBlur={() => setHint(null)}
                onKeyDown={onKeyDown}
                onClick={onClick}
                // Its outline: head, neck, back and legs.
                className="pointer-events-auto absolute inset-0 cursor-grab touch-none outline-none select-none active:cursor-grabbing data-[pose=grazing]:[clip-path:polygon(8%_58%,42%_30%,94%_30%,94%_100%,8%_100%)] data-[pose=lying]:[clip-path:polygon(8%_50%,94%_50%,94%_100%,8%_100%)] data-[pose=standing]:[clip-path:polygon(20%_2%,50%_2%,58%_40%,95%_42%,95%_100%,36%_100%,30%_38%,20%_28%)]"
              />
            }
          />
        </div>
        <LlamaMenu
          beside={beside}
          outfit={outfit}
          onWear={wear}
          hasBall={hasBall}
          onBall={giveBall}
          asleep={asleep}
          onTrick={doTrick}
          onSendHome={onSendHome}
        />
      </ContextMenu>
      <button
        ref={toy}
        hidden
        type="button"
        aria-label="Throw the ball"
        onPointerDown={onBallDown}
        onPointerMove={onBallMove}
        onPointerUp={onBallUp}
        onPointerCancel={onBallUp}
        onClick={onBallClick}
        className="pointer-events-auto absolute cursor-grab touch-none rounded-full bg-[url(/llama/ball.webp)] bg-size-[600%_400%] outline-none select-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
      />
      <div
        ref={bubble}
        id="llama-hint"
        role="tooltip"
        data-shown={hint !== null && !menuOpen}
        className="absolute rounded-full bg-foreground px-3 py-1.5 text-xs font-medium whitespace-nowrap text-background opacity-0 shadow-md transition-opacity duration-150 data-[shown=true]:opacity-100"
      >
        {hints[hint ?? "mouse"]}
      </div>
    </div>,
    document.body
  )
}
