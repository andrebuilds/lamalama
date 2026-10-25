import type { Metadata } from "next"

import { getOverview, OverviewStats } from "@/features/admin"
import { requireAdmin } from "@/features/auth"

export const metadata: Metadata = { title: "Admin" }

export default async function AdminOverviewPage() {
  await requireAdmin()
  const overview = await getOverview()

  return <OverviewStats overview={overview} />
}
