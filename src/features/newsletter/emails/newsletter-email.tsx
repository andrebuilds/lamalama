import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components"

import { site } from "@/shared/config/site"
import { EmailHeader, styles } from "@/shared/email/parts"

export type NewsletterEmailProps = {
  title: string
  description: string
  changes: { type: "new" | "improved" | "fixed"; text: string }[]
  /** Resend's placeholder in the real thing, Settings in a test. */
  unsubscribeUrl: string
}

const labels = {
  new: { text: "New", color: "#065F46" },
  improved: { text: "Improved", color: "#075985" },
  fixed: { text: "Fixed", color: "#92400E" },
}

/** One changelog entry, as an email. */
export function NewsletterEmail({
  title,
  description,
  changes,
  unsubscribeUrl,
}: NewsletterEmailProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{description}</Preview>
      <Body style={styles.body}>
        <Container style={{ ...styles.container, maxWidth: "560px" }}>
          <EmailHeader />
          <Heading style={{ ...styles.heading, fontSize: "22px" }}>
            {title}
          </Heading>
          <Text style={styles.text}>{description}</Text>
          <Section style={{ margin: "8px 0 20px" }}>
            {changes.map((change) => (
              <Text
                key={change.text}
                style={{ ...styles.text, margin: "0 0 12px" }}
              >
                <strong style={{ color: labels[change.type].color }}>
                  {labels[change.type].text}
                </strong>
                <br />
                {change.text}
              </Text>
            ))}
          </Section>
          <Button href={`${site.url}/dashboard`} style={styles.button}>
            Open {site.name}
          </Button>
          <Hr style={styles.hr} />
          <Text style={styles.muted}>
            You’re getting this because you asked for the {site.name}{" "}
            newsletter.{" "}
            <a href={unsubscribeUrl} style={{ color: "#5B6170" }}>
              Unsubscribe
            </a>{" "}
            ·{" "}
            <a href={`${site.url}/changelog`} style={{ color: "#5B6170" }}>
              Everything we shipped
            </a>
          </Text>
        </Container>
      </Body>
    </Html>
  )
}
