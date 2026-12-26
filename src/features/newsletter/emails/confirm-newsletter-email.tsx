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

/** To an address typed in the public form: is it really theirs? */
export function ConfirmNewsletterEmail({ url }: { url: string }) {
  return (
    <Html lang="en">
      <Head />
      <Preview>Confirm it and you’ll hear about what’s new</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <EmailHeader />
          <Heading style={styles.heading}>Confirm your email</Heading>
          <Text style={styles.text}>
            You asked for the {site.name} newsletter: an email when we ship
            something new. Confirm that this address is yours and you’re in.
          </Text>
          <Button href={url} style={styles.button}>
            Confirm
          </Button>
          <Hr style={styles.hr} />
          <Text style={styles.muted}>
            The link works for 7 days. If you didn’t ask for this, ignore this
            email: you won’t get the newsletter, and we’ll delete your address.
          </Text>
        </Container>
      </Body>
    </Html>
  )
}
