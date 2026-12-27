import type { Metadata } from "next"

import { DeviceList, getDevices } from "@/features/auth"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card"

export const metadata: Metadata = { title: "Devices" }

export default async function DeviceSettingsPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Devices</CardTitle>
        <CardDescription>
          Where you’re signed in to LamaLama. Sign out anything you don’t
          recognise: it can take up to 5 minutes to lose access.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <DeviceList devices={await getDevices()} />
      </CardContent>
    </Card>
  )
}
