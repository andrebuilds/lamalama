import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Text,
} from "@react-email/components"

import { site } from "@/shared/config/site"
import { EmailHeader, styles } from "@/shared/email/parts"

export type ExportReadyEmailProps = {
  /** The clip's or video's name. */
  name: string
  /** "16:9 · 0:42 · 10.4 MB" */
  details: string
  url: string
}

/** To whoever started the export: the MP4 is ready to download. */
export function ExportReadyEmail({
  name,
  details,
  url,
}: ExportReadyEmailProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>
        {name} is ready to download from {site.name}
      </Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <EmailHeader />
          <Heading style={styles.heading}>Your video is ready</Heading>
          <Text style={styles.text}>
            We finished exporting <strong>{name}</strong>. Open it to download
            the MP4 or share it with a link.
          </Text>
          <Text style={{ ...styles.muted, margin: "0 0 20px" }}>{details}</Text>
          <Button href={url} style={styles.button}>
            Download your video
          </Button>
          <ExportEmailFooter />
        </Container>
      </Body>
    </Html>
  )
}

export function ExportEmailFooter() {
  return (
    <>
      <Hr style={styles.hr} />
      <Text style={styles.muted}>
        You’re getting this because you started this export. Turn these emails
        off in{" "}
        <a href={`${site.url}/settings/profile`} style={{ color: "#5B6170" }}>
          Settings → Profile
        </a>
        .
      </Text>
    </>
  )
}
