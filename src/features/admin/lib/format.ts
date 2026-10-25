const dateTime = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
})
const date = new Intl.DateTimeFormat("en", { dateStyle: "medium" })

/** "Oct 25, 2026, 2:30 PM" */
export function formatDateTime(value: Date) {
  return dateTime.format(value)
}

/** "Oct 25, 2026" */
export function formatDate(value: Date) {
  return date.format(value)
}

/** 0 B, 340 MB, 12.5 GB (binary units, as file managers show them). */
export function formatStorage(bytes: number) {
  const units = ["B", "KB", "MB", "GB", "TB"]
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  const rounded = unit === 0 ? value : Math.round(value * 10) / 10
  return `${rounded} ${units[unit]}`
}
