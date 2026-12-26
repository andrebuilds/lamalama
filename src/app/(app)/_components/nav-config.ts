import {
  ClapperboardIcon,
  FilmIcon,
  LayoutDashboardIcon,
  PaletteIcon,
  ShieldIcon,
} from "lucide-react"

/**
 * Sidebar items: only pages that exist (§12.4), added as milestones ship.
 * Settings lives in the user menu, not here.
 * Add each new top-level route to the matcher in src/proxy.ts too.
 */
export const navItems = [
  { title: "Dashboard", href: "/dashboard", icon: LayoutDashboardIcon },
  { title: "Videos", href: "/videos", icon: ClapperboardIcon },
  { title: "Footage", href: "/footage", icon: FilmIcon },
  { title: "Brand kits", href: "/brand-kits", icon: PaletteIcon },
] as const

/** Staff console; shown below a line after the items above, to admins only. */
export const adminNavItem = {
  title: "Admin",
  href: "/admin",
  icon: ShieldIcon,
} as const

/** Top bar titles, most specific path first. */
const pageTitles: { prefix: string; title: string }[] = [
  { prefix: "/settings/profile", title: "Profile settings" },
  { prefix: "/settings/workspace", title: "Workspace settings" },
  { prefix: "/settings/api-key", title: "API key settings" },
  { prefix: "/settings/emails", title: "Email settings" },
  { prefix: "/settings", title: "Settings" },
  { prefix: "/dashboard", title: "Dashboard" },
  { prefix: "/videos", title: "Videos" },
  { prefix: "/footage", title: "Footage" },
  { prefix: "/brand-kits", title: "Brand kits" },
  { prefix: "/admin", title: "Admin" },
]

export function titleFor(pathname: string) {
  return pageTitles.find((page) => pathname.startsWith(page.prefix))?.title
}

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`)
}

/** Spacing for every user menu item, including the auth slice's sign-out. */
export const userMenuItemClass = "gap-2.5 px-2 py-2"
