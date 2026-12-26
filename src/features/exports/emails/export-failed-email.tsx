import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Text,
} from "@react-email/components"

import { site } from "@/shared/config/site"
import { EmailHeader, styles } from "@/shared/email/parts"

import { ExportEmailFooter } from "./export-ready-email"

export type ExportFailedEmailProps = {
  name: string
  /** The user-safe reason the export dialog shows. */
  reason: string
  url: string
}

/** To whoever started the export: it failed, why, and what to do. */
export function ExportFailedEmail({
  name,
  reason,
  url,
}: ExportFailedEmailProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>We couldn’t export {name}</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <EmailHeader />
          <Heading style={styles.heading}>Your export didn’t finish</Heading>
          <Text style={styles.text}>
            Something went wrong while exporting <strong>{name}</strong>. Your
            video and your edits are safe.
          </Text>
          <Text style={styles.text}>{reason}</Text>
          <Button href={url} style={styles.button}>
            Open the video
          </Button>
          <Text style={{ ...styles.muted, marginTop: "20px" }}>
            If it keeps happening, write to{" "}
            <a href={`mailto:${site.email}`} style={{ color: "#5B6170" }}>
              {site.email}
            </a>
            .
          </Text>
          <ExportEmailFooter />
        </Container>
      </Body>
    </Html>
  )
}
