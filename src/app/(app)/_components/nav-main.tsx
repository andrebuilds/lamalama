"use client"

import Link, { useLinkStatus } from "next/link"
import { usePathname } from "next/navigation"

import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
  useSidebar,
} from "@/shared/ui/sidebar"
import { Spinner } from "@/shared/ui/spinner"

import { adminNavItem, isActive, navItems } from "./nav-config"

export function NavMain({ isAdmin }: { isAdmin: boolean }) {
  return (
    <>
      <NavGroup items={navItems} />
      {isAdmin && (
        <>
          <SidebarSeparator className="mx-3 bg-sidebar-border/60 group-data-[collapsible=icon]:mx-2" />
          <NavGroup items={[adminNavItem]} />
        </>
      )}
    </>
  )
}

function NavGroup({
  items,
}: {
  items: readonly ((typeof navItems)[number] | typeof adminNavItem)[]
}) {
  const pathname = usePathname()
  const { isMobile, setOpenMobile } = useSidebar()

  return (
    <SidebarGroup>
      <SidebarMenu className="gap-1.5">
        {items.map((item) => (
          <SidebarMenuItem key={item.href}>
            <SidebarMenuButton
              render={
                <Link
                  href={item.href}
                  // Close the mobile sheet once the user picks a page.
                  onClick={() => isMobile && setOpenMobile(false)}
                />
              }
              isActive={isActive(pathname, item.href)}
              className="h-9"
              tooltip={item.title}
            >
              <NavIcon icon={item.icon} />
              <span>{item.title}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  )
}

// Swaps the icon for a spinner while the page loads.
function NavIcon({ icon: Icon }: { icon: React.ComponentType }) {
  const { pending } = useLinkStatus()
  return pending ? <Spinner /> : <Icon />
}
