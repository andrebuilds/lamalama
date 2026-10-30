"use client"

import {
  BookOpenTextIcon,
  ChevronDownIcon,
  HistoryIcon,
  LibraryBigIcon,
} from "lucide-react"
import Link from "next/link"

import { Button } from "@/shared/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu"

const resources = [
  {
    href: "/help",
    label: "Help Center",
    description: "Guides for every part of LamaLama",
    icon: BookOpenTextIcon,
  },
  {
    href: "/changelog",
    label: "Changelog",
    description: "What's new, improved and fixed",
    icon: HistoryIcon,
  },
] as const

export function ResourcesMenu() {
  return (
    <DropdownMenu>
      {/* Same size as Make it rain beside it; a square icon on phones.
          The chevron has no data-icon: the button's padding for it would
          beat max-sm:p-0 and push the phone icon off centre. */}
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 max-sm:size-8 max-sm:p-0 sm:pr-2"
          />
        }
      >
        <LibraryBigIcon />
        <span className="sr-only sm:not-sr-only">Resources</span>
        <ChevronDownIcon className="transition-transform group-aria-expanded/button:rotate-180 max-sm:hidden" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-72 max-w-[calc(100vw-2rem)] p-1.5"
      >
        {resources.map((resource) => (
          <DropdownMenuItem
            key={resource.href}
            className="gap-3 px-2 py-2"
            render={<Link href={resource.href} />}
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-background">
              <resource.icon className="size-[1.125rem]" aria-hidden />
            </span>
            <span className="grid gap-0.5">
              <span className="font-medium">{resource.label}</span>
              <span className="text-xs text-muted-foreground">
                {resource.description}
              </span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
