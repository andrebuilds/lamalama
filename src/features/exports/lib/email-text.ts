/** The export's name for a subject line: one line, not too long. */
export function subjectName(name: string) {
  const line = name.replace(/\s+/g, " ").trim()
  return line.length > 80 ? `${line.slice(0, 79)}…` : line || "Your video"
}

/** "16:9 · 0:42 · 10.4 MB", leaving out what isn't known. */
export function exportDetails(done: {
  shape: string
  durationMs: number | null
  sizeBytes: number | null
}) {
  const parts = [done.shape]
  if (done.durationMs !== null) {
    const total = Math.round(done.durationMs / 1000)
    parts.push(
      `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`
    )
  }
  if (done.sizeBytes !== null) {
    parts.push(`${Math.max(0.1, done.sizeBytes / 1024 / 1024).toFixed(1)} MB`)
  }
  return parts.join(" · ")
}
