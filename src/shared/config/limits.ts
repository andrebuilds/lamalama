/**
 * App-wide limits. LamaLama is free for now (owner, 2026-09-28): no plans,
 * any number of brand kits and clips. What's left are safety caps.
 */

const MB = 1024 * 1024

/** Every clip, uploaded or recorded. */
export const clipLimits = {
  /** Largest file a user may upload or record. */
  maxBytes: 1024 * MB,
  /** Longest clip, checked again on the real file by the worker. */
  maxDurationSeconds: 10 * 60,
} as const

/** Caps on costly AI work, per workspace. */
export const aiLimits = {
  /** "Create from URL" drafts per workspace per day (each is an AI call). */
  brandKitDraftsPerDay: 20,
  /** "Direct with AI" requests for footage motion per workspace per day. */
  motionDirectionsPerDay: 40,
  /** Key moments the AI describes from a frame, per workspace per day. */
  momentDescriptionsPerDay: 300,
  /** "Let AI choose" a graphic for a moment, per workspace per day. */
  graphicSuggestionsPerDay: 100,
  /** Clips transcribed for subtitles, per workspace per day. */
  transcriptsPerDay: 50,
} as const

/**
 * Caps per user, across all their workspaces: workspace limits alone are
 * dodged by creating more workspaces. They protect the shared worker, the
 * bucket and the email domain from a single account.
 */
export const userLimits = {
  /** Shared workspaces a user can create per day. */
  workspacesPerDay: 5,
  /** Clip uploads and recordings a user can start per day. */
  clipUploadsPerDay: 100,
  /** Exports a user can start per day. */
  exportsPerDay: 50,
  /** "Export ready / failed" emails a user gets per day. */
  exportEmailsPerDay: 10,
  /** Invitation emails a user can send per day. */
  invitesPerDay: 40,
  /** API keys a user can check against their provider per hour. */
  apiKeyChecksPerHour: 10,
  /** Profile photos, and brand kit logos, a user can upload per hour (each). */
  imagesPerHour: 10,
} as const

/**
 * Export emails for everybody together, per day. Resend's free plan sends
 * 100 emails a day, sign-in links included: past this, exports finish
 * silently so that people can always sign in.
 */
export const exportEmailsPerDay = 40

/**
 * The public newsletter form. Its confirmation emails come out of the same
 * daily quota as the sign-in links.
 */
export const newsletterLimits = {
  requestsPerEmailPerDay: 2,
  /** Everybody together. */
  requestsPerDay: 20,
  /** Test emails an admin can send themselves. */
  testsPerDay: 10,
} as const

const dayMs = 24 * 60 * 60 * 1000

/** The Privacy Policy states these periods: change both together. */
export const newsletterRetention = {
  /** A request nobody confirmed; its link stops working too. */
  pendingMs: 7 * dayMs,
  /** Someone who left. */
  leftMs: 30 * dayMs,
} as const

/** Timing of a newsletter's send (features/newsletter/sending.ts). */
export const newsletterSending = {
  /** Older changelog entries are never sent automatically. */
  freshMs: 7 * dayMs,
  /**
   * Don't ask Resend who got it before this: asked too soon it answers
   * "nobody", and keeps giving that same answer for 15 minutes.
   */
  quietMs: 5 * 60 * 1000,
  /** Resend's news about who got it can be 15 minutes old. */
  settleMs: 30 * 60 * 1000,
  /** A send this old that didn't finish lost its worker. */
  stuckMs: 2 * 60 * 60 * 1000,
  /** Opening the admin page asks Resend at most this often... */
  refreshMs: 60 * 1000,
  /** ...and no longer once the newsletter is this old. */
  watchMs: 30 * dayMs,
} as const

/** The staff console (/admin). */
export const adminLimits = {
  /** Rows per page on the Users tab. */
  usersPerPage: 20,
  /** Newest entries shown on the Logs tab (the CSV has them all). */
  auditLogRows: 50,
  /** Rows per page of newsletter subscribers. */
  subscribersPerPage: 50,
} as const
