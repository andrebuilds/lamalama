import { requireAdmin } from "@/features/auth"

import { AdminNav } from "./_admin-nav"

/**
 * The staff console: global, not tied to a workspace. Every page under it
 * calls requireAdmin() too, since Next renders layouts and pages in
 * parallel. Non-admins land on the dashboard as if it didn't exist.
 */
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await requireAdmin()

  return (
    <div className="flex w-full flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
          Admin
        </h1>
        <p className="text-muted-foreground">
          Users, sign-ups and maintenance for the whole app.
        </p>
      </div>
      <AdminNav />
      {children}
    </div>
  )
}
