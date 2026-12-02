const DAY = 24 * 60 * 60 * 1000

/** Default date range for Supplier requests: the last 90 days. */
export function supplierRequestsDefaultRange(): { from: Date; to: Date } {
  const to = new Date()
  return { from: new Date(to.getTime() - 89 * DAY), to }
}
