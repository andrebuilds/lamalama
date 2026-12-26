import "server-only"

import { tokenSchema } from "./schema"
import * as service from "./service"

export { isSubscribed } from "./service"

/** For the pages behind the emails' links; null if the link is unknown. */
export async function getSubscriberByToken(token: string) {
  const parsed = tokenSchema.safeParse(token)
  return parsed.success ? service.findByToken(parsed.data) : null
}
