"use client"

import { LaptopIcon, SmartphoneIcon } from "lucide-react"
import { useTransition } from "react"

import { Badge } from "@/shared/ui/badge"
import { Button } from "@/shared/ui/button"
import { toast } from "@/shared/ui/toast"

import { signOutDevice, signOutOtherDevices } from "../device-actions"

export type Device = {
  id: string
  name: string
  isPhone: boolean
  isCurrent: boolean
  signedIn: string
  lastActive: string
}

/** Where you're signed in, with a way out for each one but this. */
export function DeviceList({ devices }: { devices: Device[] }) {
  const [isPending, startTransition] = useTransition()

  const run = (
    action: () => ReturnType<typeof signOutOtherDevices>,
    done: string
  ) =>
    startTransition(async () => {
      const result = await action()
      toast.add(
        result.ok
          ? { type: "success", title: done }
          : { type: "error", title: result.error.message }
      )
    })

  return (
    <div className="flex flex-col gap-6">
      <ul className="flex flex-col divide-y" aria-label="Devices">
        {devices.map((device) => (
          <li
            key={device.id}
            className="flex items-center gap-3 py-4 first:pt-0 last:pb-0"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              {device.isPhone ? (
                <SmartphoneIcon className="size-5" aria-hidden />
              ) : (
                <LaptopIcon className="size-5" aria-hidden />
              )}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                {device.name}
                {device.isCurrent && (
                  <Badge variant="secondary">This device</Badge>
                )}
              </span>
              <span className="flex flex-col text-sm text-muted-foreground sm:flex-row sm:gap-3">
                <span>Signed in {device.signedIn}</span>
                {!device.isCurrent && (
                  <span>Last used {device.lastActive}</span>
                )}
              </span>
            </div>
            {!device.isCurrent && (
              <Button
                variant="outline"
                size="sm"
                aria-label={`Sign out ${device.name}`}
                disabled={isPending}
                onClick={() =>
                  run(
                    () => signOutDevice(device.id),
                    `${device.name} is signed out`
                  )
                }
              >
                Sign out
              </Button>
            )}
          </li>
        ))}
      </ul>
      {devices.length > 2 && (
        <Button
          variant="outline"
          className="w-fit"
          disabled={isPending}
          onClick={() =>
            run(signOutOtherDevices, "Every other device is signed out")
          }
        >
          Sign out every other device
        </Button>
      )}
    </div>
  )
}
