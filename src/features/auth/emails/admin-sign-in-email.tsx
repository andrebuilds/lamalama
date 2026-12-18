import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Preview,
  Row,
  Section,
  Text,
} from "@react-email/components"

import { site } from "@/shared/config/site"

// Email clients ignore stylesheets, so styles are inline.
const styles = {
  body: {
    backgroundColor: "#EEF0F3",
    fontFamily:
      "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif",
    padding: "32px 0",
  },
  container: {
    backgroundColor: "#FFFFFF",
    borderRadius: "10px",
    margin: "0 auto",
    maxWidth: "480px",
    padding: "32px",
  },
  heading: { color: "#15171C", fontSize: "20px", margin: "0 0 16px" },
  brandName: {
    color: "#15171C",
    fontSize: "16px",
    fontWeight: 600,
    margin: 0,
  },
  text: { color: "#15171C", fontSize: "14px", lineHeight: "22px" },
  button: {
    backgroundColor: "#15171C",
    borderRadius: "8px",
    color: "#FFFFFF",
    fontSize: "14px",
    fontWeight: 500,
    padding: "10px 16px",
  },
  muted: { color: "#5B6170", fontSize: "12px", lineHeight: "18px" },
} as const

export function AdminSignInEmail() {
  return (
    <Html lang="en">
      <Head />
      <Preview>Sign in to {site.name} with Google or GitHub</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          {/* Absolute URL: email clients can't load relative assets. The
              favicon asset has thickened strokes, so it stays legible small. */}
          <Section style={{ marginBottom: "20px" }}>
            <Row>
              <Column style={{ width: "40px" }}>
                <Img
                  src={`${site.url}/favicon/android-chrome-192x192.png`}
                  width="32"
                  height="32"
                  alt=""
                  style={{ display: "block" }}
                />
              </Column>
              <Column>
                <Text style={styles.brandName}>{site.name}</Text>
              </Column>
            </Row>
          </Section>
          <Heading style={styles.heading}>Sign in to {site.name}</Heading>
          <Text style={styles.text}>
            Someone asked for a sign-in link for this address. This account has
            staff access, so it can’t sign in with an email link: use Google or
            GitHub, which protect it with two-step verification.
          </Text>
          <Button href={`${site.url}/sign-in`} style={styles.button}>
            Go to sign-in
          </Button>
          <Hr style={{ borderColor: "#D5D9E0", margin: "24px 0" }} />
          <Text style={styles.muted}>
            If you didn’t ask for this, you can ignore this email. Nobody got a
            link to your account.
          </Text>
        </Container>
      </Body>
    </Html>
  )
}
