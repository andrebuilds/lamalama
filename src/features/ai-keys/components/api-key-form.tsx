"use client"

import { useRouter } from "next/navigation"
import { useActionState, useEffect, useState } from "react"

import { aiProviders, detectProvider } from "@/shared/ai/providers"
import { Button } from "@/shared/ui/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/shared/ui/field"
import { Input } from "@/shared/ui/input"
import { Spinner } from "@/shared/ui/spinner"
import { toast } from "@/shared/ui/toast"

import { saveApiKey } from "../actions"
import { apiKeyMaxLength } from "../schema"
import { KeyUnlocks, ProviderGuide } from "./key-unlocks"

/**
 * Add a key. Its shape says whose it is, and what it unlocks shows before
 * it's saved. The key is validated live against its provider and never
 * travels back to the client.
 */
export function ApiKeyForm({
  label = "Your API key",
  redirectTo,
}: {
  label?: string
  /** Where to go after a successful save (used by /welcome). */
  redirectTo?: string
}) {
  const router = useRouter()
  const [apiKey, setApiKey] = useState("")
  const [saved, saveAction, isSaving] = useActionState(
    async (
      previous: Awaited<ReturnType<typeof saveApiKey>> | null,
      formData: FormData
    ) => {
      const result = await saveApiKey(previous, formData)
      if (result.ok) setApiKey("")
      return result
    },
    null
  )
  const provider = detectProvider(apiKey)

  useEffect(() => {
    if (!saved) return
    if (saved.ok) {
      toast.add({
        type: "success",
        title: `${aiProviders[saved.data.provider].name} key saved`,
      })
      if (redirectTo) router.replace(redirectTo)
    } else if (saved.error.code !== "VALIDATION") {
      toast.add({ type: "error", title: saved.error.message })
    }
  }, [saved, redirectTo, router])

  const keyError =
    saved && !saved.ok ? saved.error.fieldErrors?.apiKey?.[0] : undefined

  return (
    <div className="flex flex-col gap-4">
      <form action={saveAction}>
        <Field data-invalid={keyError ? true : undefined}>
          <FieldLabel htmlFor="ai-api-key">{label}</FieldLabel>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Input
              id="ai-api-key"
              name="apiKey"
              type="password"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder="Paste your key here"
              maxLength={apiKeyMaxLength}
              autoComplete="off"
              aria-invalid={keyError ? true : undefined}
              required
            />
            <Button type="submit" disabled={isSaving}>
              {isSaving && <Spinner data-icon="inline-start" />}
              Save key
            </Button>
          </div>
          {keyError ? (
            <FieldError>{keyError}</FieldError>
          ) : (
            <FieldDescription>
              {provider
                ? `Checked with ${aiProviders[provider].name} before saving, then stored encrypted and never shown again.`
                : "We recognise whose it is, check it with them, then store it encrypted."}
            </FieldDescription>
          )}
        </Field>
      </form>
      <div aria-live="polite">
        {provider && (
          <div className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3.5">
            <p className="text-sm font-medium">
              {aiProviders[provider].name} key: what it unlocks
            </p>
            <KeyUnlocks provider={provider} />
          </div>
        )}
      </div>
      {!provider && <ProviderGuide />}
    </div>
  )
}
