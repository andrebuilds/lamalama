import { HeartIcon } from "lucide-react"

import { site } from "@/shared/config/site"
import { cn } from "@/shared/lib/utils"
import { buttonVariants } from "@/shared/ui/button"

/**
 * Link to the project's GitHub Sponsors page (site.sponsor), next to the
 * GitHub star link in the app header and the marketing footer.
 */
export function SponsorLink({ className }: { className?: string }) {
  return (
    <a
      href={site.sponsor}
      target="_blank"
      rel="noreferrer"
      aria-label={`Sponsor ${site.name} on GitHub`}
      className={cn(
        buttonVariants({ variant: "ghost", size: "sm" }),
        "gap-1.5 px-2.5",
        className
      )}
    >
      <HeartIcon className="size-4 text-pink-600 dark:text-pink-400" />
      <span className="text-xs font-medium">Sponsor</span>
    </a>
  )
}
