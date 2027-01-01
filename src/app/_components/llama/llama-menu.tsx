"use client"

import {
  AlarmClockIcon,
  GlassesIcon,
  HouseIcon,
  LayersIcon,
  MoonIcon,
  MusicIcon,
  PartyPopperIcon,
  RabbitIcon,
  RibbonIcon,
  SparklesIcon,
  VolleyballIcon,
} from "lucide-react"

import { useIsMobile } from "@/shared/hooks/use-mobile"
import {
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/shared/ui/dropdown-menu"

import { surpriseOutfit, wardrobe, type Outfit } from "./wardrobe"

export type Trick = "jump" | "dance" | "sleep" | "wake"

const shelves = [
  { slot: "hat", label: "Hat", none: "No hat", Icon: PartyPopperIcon },
  { slot: "glasses", label: "Glasses", none: "No glasses", Icon: GlassesIcon },
  {
    slot: "neck",
    label: "Scarf or bow tie",
    none: "Neither",
    Icon: RibbonIcon,
  },
] as const

/** What you can do with the llama, on right click. */
export function LlamaMenu({
  beside,
  outfit,
  onWear,
  hasBall,
  onBall,
  asleep,
  onTrick,
  onSendHome,
}: {
  /** Where the llama is: the menu opens next to it, so you see what you pick. */
  beside: () => DOMRect
  outfit: Outfit
  onWear: (outfit: Outfit) => void
  hasBall: boolean
  onBall: (give: boolean) => void
  asleep: boolean
  onTrick: (trick: Trick) => void
  onSendHome: () => void
}) {
  const narrow = useIsMobile()
  return (
    <DropdownMenuContent
      className="w-56"
      anchor={{ getBoundingClientRect: beside }}
      // On a phone there's no room beside it, and a menu under the finger
      // that has just opened it would be pressed on the way up.
      side={narrow ? "top" : "right"}
      align={narrow ? "center" : "end"}
      sideOffset={8}
    >
      <DropdownMenuItem onClick={() => onBall(!hasBall)}>
        <VolleyballIcon />
        {hasBall ? "Put the ball away" : "Give it a ball"}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => onTrick("dance")}>
        <MusicIcon />
        Dance
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => onTrick("jump")}>
        <RabbitIcon />
        Jump for joy
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => onTrick(asleep ? "wake" : "sleep")}>
        {asleep ? <AlarmClockIcon /> : <MoonIcon />}
        {asleep ? "Wake it up" : "Take a nap"}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      {shelves.map(({ slot, label, none, Icon }) => (
        <DropdownMenuSub key={slot}>
          <DropdownMenuSubTrigger>
            <Icon />
            {label}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="min-w-40">
            <DropdownMenuRadioGroup
              value={outfit[slot]}
              onValueChange={(value) => onWear({ ...outfit, [slot]: value })}
            >
              <DropdownMenuRadioItem value={null}>{none}</DropdownMenuRadioItem>
              {wardrobe[slot].map((item) => (
                <DropdownMenuRadioItem key={item.value} value={item.value}>
                  {item.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      ))}
      <DropdownMenuCheckboxItem
        checked={outfit.blanket}
        onCheckedChange={(blanket) => onWear({ ...outfit, blanket })}
      >
        <LayersIcon />
        Blanket
      </DropdownMenuCheckboxItem>
      <DropdownMenuItem
        closeOnClick={false}
        onClick={() => onWear(surpriseOutfit(outfit))}
      >
        <SparklesIcon />
        Surprise me
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={onSendHome}>
        <HouseIcon />
        Send it home
      </DropdownMenuItem>
    </DropdownMenuContent>
  )
}
