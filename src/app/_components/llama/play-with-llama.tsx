"use client"

import { HouseIcon, PawPrintIcon } from "lucide-react"
import dynamic from "next/dynamic"
import { useEffect, useRef, useState } from "react"

import { Button } from "@/shared/ui/button"
import { Spinner } from "@/shared/ui/spinner"
import { toast } from "@/shared/ui/toast"

import type { LlamaSheets } from "./stage"

const LlamaStage = dynamic(() => import("./stage").then((m) => m.LlamaStage), {
  ssr: false,
})

type Visit =
  | { state: "away" }
  | { state: "coming" }
  | { state: "here"; sheets: LlamaSheets }
  | { state: "leaving"; sheets: LlamaSheets }

const labels = {
  away: "Play with our llama",
  coming: "Calling the llama…",
  here: "Send the llama home",
  leaving: "Bye, llama!",
} as const

/**
 * Calls the llama onto the page: it falls in, walks about, grazes and can
 * be petted and picked up. Nothing of it is downloaded before the click.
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

  const onClick = async () => {
    if (visit.state === "here") {
      setVisit({ state: "leaving", sheets: visit.sheets })
      return
    }
    if (visit.state !== "away") return
    setVisit({ state: "coming" })
    try {
      const { loadLlama } = await import("./stage")
      const sheets = await loadLlama()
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
          onGone={() => setVisit({ state: "away" })}
        />
      )}
    </>
  )
}
