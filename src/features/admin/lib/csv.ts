/**
 * CSV for the audit log export. Every cell is quoted, and a cell that
 * starts like a formula (=, +, -, @, tab, carriage return) gets a leading
 * apostrophe, so a spreadsheet shows it as text instead of running it
 * (OWASP "CSV injection").
 */
export function toCsv(rows: readonly (readonly unknown[])[]): string {
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n"
}

export function csvCell(value: unknown): string {
  let text =
    value === null || value === undefined
      ? ""
      : value instanceof Date
        ? value.toISOString()
        : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replaceAll('"', '""')}"`
}
