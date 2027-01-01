"use client"

import { useTransition } from "react"

import { aiProviders, type AiProviderId } from "@/shared/ai/providers"
import type { Result } from "@/shared/lib/result"
import { Badge } from "@/shared/ui/badge"
import { Button } from "@/shared/ui/button"
import { toast } from "@/shared/ui/toast"

import { chooseMainKey, removeApiKey } from "../actions"
import { KeyUnlocks } from "./key-unlocks"

/** The workspace's saved keys, and which one runs the AI features. */
export function AiKeys({
  keys,
}: {
  keys: { provider: AiProviderId; hint: string; isMain: boolean }[]
}) {
  const [isPending, startTransition] = useTransition()
  const run = (action: () => Promise<Result<unknown>>, done: string) =>
    startTransition(async () => {
      const result = await action()
      if (result.ok) toast.add({ type: "success", title: done })
      else toast.add({ type: "error", title: result.error.message })
    })

  return (
    <ul className="divide-y rounded-lg border">
      {keys.map(({ provider, hint, isMain }) => {
        const { name, prefix } = aiProviders[provider]
        return (
          <li key={provider} className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="font-medium">{name}</span>
              <code className="text-xs text-muted-foreground">
                {prefix}••••{hint}
              </code>
              {isMain && <Badge>Runs your AI editing</Badge>}
              <span className="ml-auto flex gap-2">
                {!isMain && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() =>
                      run(
                        () => chooseMainKey(provider),
                        `AI editing now runs on ${name}`
                      )
                    }
                  >
                    Use for AI editing
                    <span className="sr-only"> with {name}</span>
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={isPending}
                  onClick={() =>
                    run(() => removeApiKey(provider), `${name} key removed`)
                  }
                >
                  Remove<span className="sr-only"> the {name} key</span>
                </Button>
              </span>
            </div>
            <KeyUnlocks
              provider={provider}
              hasSubtitles={keys.some((k) => aiProviders[k.provider].subtitles)}
            />
          </li>
        )
      })}
    </ul>
  )
}
