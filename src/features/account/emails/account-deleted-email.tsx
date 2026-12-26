import {
  Body,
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

const link = { color: "#5B6170" }

/** Last email to a deleted account: confirms what is gone. */
export function AccountDeletedEmail({
  workspaceCount,
}: {
  workspaceCount: number
}) {
  return (
    <Html lang="en">
      <Head />
      <Preview>Your {site.name} account has been deleted</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <EmailHeader />
          <Heading style={styles.heading}>Your account is deleted</Heading>
          <Text style={styles.text}>
            As you asked, we deleted your {site.name} account
            {workspaceCount === 0
              ? ""
              : workspaceCount === 1
                ? " and the workspace you owned, with every brand kit, clip and video inside"
                : ` and the ${workspaceCount} workspaces you owned, with every brand kit, clip and video inside`}
            . It can’t be undone.
          </Text>
          <Text style={styles.text}>
            Copies in our backups disappear within 30 days. This is the last
            email you’ll get from us about this account.
          </Text>
          <Text style={styles.text}>
            Thank you for trying {site.name}. You can come back whenever you
            like.
          </Text>
          <Hr style={styles.hr} />
          <Text style={styles.muted}>
            You didn’t do this? Write to{" "}
            <a href={`mailto:${site.email}`} style={link}>
              {site.email}
            </a>{" "}
            right away. How we handle data:{" "}
            <a href={`${site.url}/privacy`} style={link}>
              Privacy Policy
            </a>
            .
          </Text>
        </Container>
      </Body>
    </Html>
  )
}
