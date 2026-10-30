import { MarketingLlamas } from "./_components/marketing-llamas"
import { SiteFooter } from "./_components/site-footer"
import { SiteHeader } from "./_components/site-header"

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="relative flex-1">
        {children}
        <MarketingLlamas />
      </main>
      <SiteFooter />
    </div>
  )
}
