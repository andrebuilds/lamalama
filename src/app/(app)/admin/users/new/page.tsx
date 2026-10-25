import type { Metadata } from "next"

import { CreateUserForm } from "@/features/admin"
import { requireAdmin } from "@/features/auth"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card"

export const metadata: Metadata = { title: "Add user · Admin" }

export default async function AdminAddUserPage() {
  await requireAdmin()

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Add a user</CardTitle>
        <CardDescription>
          Creates a regular account, even while sign-ups are closed, and sends
          a welcome email. There’s no password: they sign in with this email
          address. Their workspace is set up the first time they sign in.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <CreateUserForm />
      </CardContent>
    </Card>
  )
}
