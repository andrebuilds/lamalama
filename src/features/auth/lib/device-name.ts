// Order matters: most browsers also claim to be Chrome or Safari.
const browsers: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
]
const systems: [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/Macintosh|Mac OS X/, "Mac"],
  [/CrOS/, "Chromebook"],
  [/Linux/, "Linux"],
]

/** "Chrome on Windows", from what the browser says about itself. */
export function deviceName(browserText: string | null | undefined) {
  const find = (list: [RegExp, string][]) =>
    list.find(([pattern]) => pattern.test(browserText ?? ""))?.[1]
  const browser = find(browsers) ?? "Unknown browser"
  const system = find(systems)
  return system ? `${browser} on ${system}` : browser
}
