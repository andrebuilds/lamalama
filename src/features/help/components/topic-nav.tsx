"use client"

import { useEffect, useRef, useState } from "react"

import { cn } from "@/shared/lib/utils"

export type TopicLink = { id: string; title: string }

/**
 * The Help Center's topic list with scroll spy: the topic being read is
 * highlighted. It stays in view under the sticky site header: a column on
 * large screens, a row of chips that scrolls sideways on smaller ones.
 */
export function TopicNav({ topics }: { topics: readonly TopicLink[] }) {
  const [active, setActive] = useState(topics[0]?.id)
  const row = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const visible = new Set<string>()
    // A topic counts as "being read" while it crosses the top 40% of the
    // viewport; the first such topic in page order wins.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id)
          else visible.delete(entry.target.id)
        }
        const first = topics.find((topic) => visible.has(topic.id))
        if (first) setActive(first.id)
      },
      { rootMargin: "-120px 0px -55% 0px" }
    )
    for (const topic of topics) {
      const section = document.getElementById(topic.id)
      if (section) observer.observe(section)
    }
    return () => observer.disconnect()
  }, [topics])

  // Keeps the active chip in view in the sideways row, without moving
  // the page (scrollIntoView would scroll the window too).
  useEffect(() => {
    const list = row.current
    const chip = list?.querySelector<HTMLElement>(`[data-topic="${active}"]`)
    if (!list || !chip || list.scrollWidth <= list.clientWidth) return
    list.scrollTo({
      left: chip.offsetLeft - (list.clientWidth - chip.offsetWidth) / 2,
      behavior: "smooth",
    })
  }, [active])

  return (
    <nav
      aria-label="Help topics"
      className="sticky top-16 z-10 -mx-4 min-w-0 self-start border-b bg-background/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 md:-mx-8 md:px-8 lg:top-24 lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none"
    >
      <p className="mb-2 hidden text-sm font-medium lg:block">Topics</p>
      <ul
        ref={row}
        className="relative flex [scrollbar-width:none] gap-1.5 overflow-x-auto lg:flex-col lg:gap-0.5 lg:overflow-visible"
      >
        {topics.map((topic) => {
          const isActive = topic.id === active
          return (
            <li key={topic.id} data-topic={topic.id} className="shrink-0">
              <a
                href={`#${topic.id}`}
                aria-current={isActive ? "location" : undefined}
                className={cn(
                  "block rounded-md px-3 py-1.5 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                  "max-lg:rounded-full max-lg:border lg:-mx-3 lg:whitespace-normal",
                  isActive &&
                    "bg-muted font-medium text-foreground max-lg:border-foreground/20"
                )}
              >
                {topic.title}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
