import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card"
import { LinkButton } from "@/shared/ui/link-button"

/** The link is wrong, too old, or its address is gone from the list. */
export function DeadLink({ text }: { text: string }) {
  return (
    <Card className="[--card-spacing:--spacing(6)] sm:[--card-spacing:--spacing(8)]">
      <CardHeader className="gap-2 text-center">
        <CardTitle className="text-2xl font-semibold tracking-tight">
          <h1>This link doesn’t work any more</h1>
        </CardTitle>
        <CardDescription className="text-base">{text}</CardDescription>
      </CardHeader>
      <CardContent>
        <LinkButton href="/changelog" variant="outline" className="w-full">
          Go to the changelog
        </LinkButton>
      </CardContent>
    </Card>
  )
}
