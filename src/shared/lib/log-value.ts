/**
 * Makes a value safe to put in a log line: line breaks and other control
 * characters become spaces (nobody can forge an extra log entry), and long
 * values are cut. Use it for anything that came from a request, even when
 * it was validated.
 */
export function logValue(value: unknown, max = 200): string {
  const text = String(value).replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ")
  return text.length > max ? `${text.slice(0, max)}…` : text
}
