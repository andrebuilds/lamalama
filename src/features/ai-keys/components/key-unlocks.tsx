import { CheckIcon, MinusIcon } from "lucide-react"

import {
  aiProviderIds,
  aiProviders,
  type AiProviderId,
} from "@/shared/ai/providers"
import { cn } from "@/shared/lib/utils"
import { Badge } from "@/shared/ui/badge"

const withSubtitles = aiProviderIds
  .filter((id) => aiProviders[id].subtitles)
  .map((id) => aiProviders[id].name)
  .join(", ")
  .replace(/, ([^,]+)$/, " or $1")

const subtitles = {
  words: "Subtitles, with each word lit up as you say it",
  phrases: "Subtitles, with the time of each word estimated from your pauses",
} as const

function Line({ on, children }: { on: boolean; children: React.ReactNode }) {
  const Icon = on ? CheckIcon : MinusIcon
  return (
    <li className={cn("flex gap-2", !on && "text-muted-foreground")}>
      <Icon
        className={cn("mt-0.5 size-4 shrink-0", on && "text-primary")}
        aria-hidden
      />
      <span>
        <span className="sr-only">{on ? "Yes: " : "No: "}</span>
        {children}
      </span>
    </li>
  )
}

const Soon = () => (
  <Badge variant="secondary" className="ml-1 align-middle">
    Coming soon
  </Badge>
)

/** What a provider's key turns on, and what it can't. */
export function KeyUnlocks({
  provider,
  hasSubtitles = false,
}: {
  provider: AiProviderId
  /** Another of the workspace's keys already takes care of them. */
  hasSubtitles?: boolean
}) {
  const { name, subtitles: support } = aiProviders[provider]
  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      <Line on>
        AI editing: directed videos, described moments, graphics and brand kits
        from a website
      </Line>
      {support ? (
        <Line on>
          {subtitles[support]} <Soon />
        </Line>
      ) : (
        <Line on={false}>
          No subtitles: {name} can’t transcribe audio.{" "}
          {!hasSubtitles && (
            <>
              For those, add a key from {withSubtitles}. <Soon />
            </>
          )}
        </Line>
      )}
    </ul>
  )
}

const short = {
  words: "AI editing and subtitles",
  phrases: "AI editing and subtitles, a little less precise",
  none: "AI editing, no subtitles",
} as const

/** For someone who doesn't know which key to bring. */
export function ProviderGuide() {
  return (
    <div className="flex flex-col gap-2">
      <ul className="divide-y rounded-lg border text-sm">
        {aiProviderIds.map((id) => {
          const { name, keysUrl, subtitles: support } = aiProviders[id]
          return (
            <li
              key={id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5"
            >
              <span>
                <span className="font-medium">{name}</span>
                <span className="block text-muted-foreground">
                  {short[support ?? "none"]}
                </span>
              </span>
              <a
                href={keysUrl}
                target="_blank"
                rel="noreferrer"
                className="font-medium underline-offset-4 hover:underline"
              >
                Get a key<span className="sr-only"> from {name}</span>
              </a>
            </li>
          )
        })}
      </ul>
      <p className="text-xs text-muted-foreground">
        Subtitles are coming soon. Everything else works today.
      </p>
    </div>
  )
}
