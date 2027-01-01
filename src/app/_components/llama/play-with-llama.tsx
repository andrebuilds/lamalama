"use client"

import { HouseIcon, PawPrintIcon } from "lucide-react"
import dynamic from "next/dynamic"
import { useEffect, useRef, useState } from "react"

import { Button } from "@/shared/ui/button"
import { Spinner } from "@/shared/ui/spinner"
import { toast } from "@/shared/ui/toast"

import { fetchSheets, toCome, wornLast, type Sheets } from "./wardrobe"

const LlamaStage = dynamic(() => import("./stage").then((m) => m.LlamaStage), {
  ssr: false,
})

type Visit =
  | { state: "away" }
  | { state: "coming" }
  | { state: "here"; sheets: Sheets }
  | { state: "leaving"; sheets: Sheets }

const labels = {
  away: "Play with our llama",
  coming: "Calling the llama…",
  here: "Send the llama home",
  leaving: "Bye, llama!",
} as const

/**
 * Calls the llama onto the page: it falls in, walks about, grazes, can be
 * petted, picked up and dressed, and plays ball. None of its pictures are
 * downloaded before the click.
 */
export function PlayWithLlama() {
  const [visit, setVisit] = useState<Visit>({ state: "away" })
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const sendHome = () =>
    setVisit((now) =>
      now.state === "here" ? { state: "leaving", sheets: now.sheets } : now
    )

  const onClick = async () => {
    if (visit.state === "here") {
      sendHome()
      return
    }
    if (visit.state !== "away") return
    setVisit({ state: "coming" })
    try {
      const [sheets] = await Promise.all([
        fetchSheets(toCome(wornLast())),
        import("./stage"),
      ])
      if (mounted.current) setVisit({ state: "here", sheets })
    } catch {
      if (!mounted.current) return
      setVisit({ state: "away" })
      toast.add({
        type: "error",
        title: "The llama got lost on the way. Try again.",
      })
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="gap-1.5 max-md:size-8 max-md:p-0"
        onClick={onClick}
        aria-busy={visit.state === "coming"}
        // Not `disabled`: that would drop the focus of who pressed it.
        aria-disabled={visit.state === "coming" || visit.state === "leaving"}
      >
        {visit.state === "coming" ? (
          <Spinner />
        ) : visit.state === "away" ? (
          <PawPrintIcon />
        ) : (
          <HouseIcon />
        )}
        {/* Visually hidden on small screens, still the button's name. */}
        <span className="sr-only md:not-sr-only">{labels[visit.state]}</span>
      </Button>
      {(visit.state === "here" || visit.state === "leaving") && (
        <LlamaStage
          sheets={visit.sheets}
          goingHome={visit.state === "leaving"}
          onSendHome={sendHome}
          onGone={() => setVisit({ state: "away" })}
        />
      )}
    </>
  )
}
