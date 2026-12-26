"use client"

import {
  LayoutDashboardIcon,
  MailIcon,
  ScrollTextIcon,
  ShieldIcon,
  UserPlusIcon,
  UsersIcon,
} from "lucide-react"
import Link, { useLinkStatus } from "next/link"
import { usePathname } from "next/navigation"

import { Spinner } from "@/shared/ui/spinner"
import { Tabs, TabsList, TabsTrigger } from "@/shared/ui/tabs"

const tabs = [
  { href: "/admin", label: "Overview", icon: LayoutDashboardIcon },
  { href: "/admin/users", label: "Users", icon: UsersIcon },
  { href: "/admin/users/new", label: "Add user", icon: UserPlusIcon },
  { href: "/admin/newsletter", label: "Newsletter", icon: MailIcon },
  { href: "/admin/security", label: "Security", icon: ShieldIcon },
  { href: "/admin/logs", label: "Logs", icon: ScrollTextIcon },
]

/** Link tabs, like the settings nav: each tab has its own URL. */
export function AdminNav() {
  const pathname = usePathname()

  return (
    // A newsletter's own page keeps the tab it was opened from.
    <Tabs
      value={
        pathname.startsWith("/admin/newsletter/")
          ? "/admin/newsletter"
          : pathname
      }
    >
      <TabsList aria-label="Admin" className="max-w-full overflow-x-auto">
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
// same size, so the tab doesn't change width.
function TabIcon({ icon: Icon }: { icon: React.ComponentType }) {
  const { pending } = useLinkStatus()
  return pending ? <Spinner /> : <Icon />
}
