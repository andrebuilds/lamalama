import type { NewsletterDelivery, NewsletterStatus } from "@/shared/db"

import type { SubscriberState } from "../service"

type Label = {
  text: string
  variant: "default" | "secondary" | "outline" | "destructive"
}

export const statusLabels: Record<NewsletterStatus | "NOT_SENT", Label> = {
  NOT_SENT: { text: "Not sent", variant: "outline" },
  QUEUED: { text: "Sending", variant: "secondary" },
  SENDING: { text: "Sending", variant: "secondary" },
  SENT: { text: "Sent", variant: "default" },
  FAILED: { text: "Failed", variant: "destructive" },
}

export const deliveryLabels: Record<NewsletterDelivery, Label> = {
  PENDING: { text: "Not sent", variant: "outline" },
  SENT: { text: "On its way", variant: "secondary" },
  DELIVERED: { text: "Delivered", variant: "default" },
  BOUNCED: { text: "Bounced", variant: "destructive" },
  SUPPRESSED: { text: "Blocked by Resend", variant: "destructive" },
  COMPLAINED: { text: "Marked as spam", variant: "destructive" },
  SKIPPED: { text: "Left before it", variant: "outline" },
}

export const stateLabels: Record<SubscriberState, Label> = {
  subscribed: { text: "Subscribed", variant: "default" },
  pending: { text: "Not confirmed", variant: "outline" },
  expired: { text: "Never confirmed", variant: "outline" },
  left: { text: "Left", variant: "secondary" },
}

export const sourceLabels: Record<string, string> = {
  settings: "Settings",
  welcome: "Welcome page",
  changelog: "Changelog form",
}
