"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"

const everyMs = 4000
// A worker that's down must not keep a forgotten tab asking forever.
const times = 30

/** Reloads the page's data while a newsletter is being handed to Resend. */
export function RefreshWhileSending() {
  const router = useRouter()
  useEffect(() => {
    let left = times
    const timer = setInterval(() => {
      router.refresh()
      if (--left === 0) clearInterval(timer)
    }, everyMs)
    return () => clearInterval(timer)
  }, [router])
  return null
}
