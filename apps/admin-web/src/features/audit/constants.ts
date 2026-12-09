const DAY = 24 * 60 * 60 * 1000

/** Default date range for the audit log: the last 30 days. */
export function auditDefaultRange(): { from: Date; to: Date } {
  const to = new Date()
  return { from: new Date(to.getTime() - 29 * DAY), to }
}
