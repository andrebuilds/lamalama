"use client"

import { UserPlusIcon } from "lucide-react"
import { useActionState, useEffect, useState } from "react"

import { Button } from "@/shared/ui/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/shared/ui/field"
import { Input } from "@/shared/ui/input"
import { Spinner } from "@/shared/ui/spinner"
import { toast } from "@/shared/ui/toast"

import { createUser } from "../actions"

/**
 * Add user: name and email. The account is a regular user with no
 * password; the welcome email tells them to sign in with that address.
 */
export function CreateUserForm() {
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [result, formAction, isPending] = useActionState(
    async (...args: Parameters<typeof createUser>) => {
      const next = await createUser(...args)
      if (next.ok) {
        setName("")
        setEmail("")
      }
      return next
    },
    null
  )

  useEffect(() => {
    if (!result) return
    if (result.ok) {
      toast.add({
        type: "success",
        title: `${result.data.name} added`,
        description: `A welcome email is on its way to ${result.data.email}.`,
      })
    } else if (!result.error.fieldErrors) {
      toast.add({ type: "error", title: result.error.message })
    }
  }, [result])

  const fieldErrors =
    result && !result.ok ? result.error.fieldErrors : undefined
  const nameError = fieldErrors?.name?.[0]
  const emailError = fieldErrors?.email?.[0]

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <FieldGroup>
        <Field data-invalid={nameError ? true : undefined}>
          <FieldLabel htmlFor="new-user-name">Name</FieldLabel>
          <Input
            id="new-user-name"
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="off"
            required
          />
          {nameError && <FieldError>{nameError}</FieldError>}
        </Field>
        <Field data-invalid={emailError ? true : undefined}>
          <FieldLabel htmlFor="new-user-email">Email</FieldLabel>
          <Input
            id="new-user-email"
            name="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@company.com"
            autoComplete="off"
            required
          />
          <FieldDescription>
            They sign in with this address, by email link, Google or GitHub.
          </FieldDescription>
          {emailError && <FieldError>{emailError}</FieldError>}
        </Field>
      </FieldGroup>
      <div>
        <Button type="submit" disabled={isPending}>
          {isPending ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <UserPlusIcon data-icon="inline-start" />
          )}
          Add user
        </Button>
      </div>
    </form>
  )
}
