"use client"

import { BuildingIcon, KeyIcon, MailIcon, UserIcon } from "lucide-react"
import Link, { useLinkStatus } from "next/link"
import { usePathname } from "next/navigation"

import { Spinner } from "@/shared/ui/spinner"
import { Tabs, TabsList, TabsTrigger } from "@/shared/ui/tabs"

const tabs = [
  { href: "/settings/profile", label: "Profile", icon: UserIcon },
  { href: "/settings/workspace", label: "Workspace", icon: BuildingIcon },
  { href: "/settings/api-key", label: "API key", icon: KeyIcon },
  { href: "/settings/emails", label: "Emails", icon: MailIcon },
]

/**
 * shadcn Tabs whose triggers are real links, so each tab has its own URL.
 * The active tab follows the current path.
 */
export function SettingsNav() {
  const pathname = usePathname()

  return (
    <Tabs value={pathname}>
      <TabsList aria-label="Settings">
        {tabs.map((tab) => (
          <TabsTrigger
            key={tab.href}
            value={tab.href}
            nativeButton={false}
            render={<Link href={tab.href} />}
          >
            <TabIcon icon={tab.icon} />
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}

// Icon becomes a spinner while the tab's page loads;
// same size, so the tab doesn't change width. Phones show the labels only:
// with icons, four tabs are wider than a 375px screen.
function TabIcon({
  icon: Icon,
}: {
  icon: React.ComponentType<{ className?: string }>
}) {
  const { pending } = useLinkStatus()
  return pending ? (
    <Spinner className="max-sm:hidden" />
  ) : (
    <Icon className="max-sm:hidden" />
  )
}
