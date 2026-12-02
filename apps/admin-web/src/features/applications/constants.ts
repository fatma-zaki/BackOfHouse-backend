const DAY = 24 * 60 * 60 * 1000

/** Default date range for Applications: the last 30 days. */
export function applicationsDefaultRange(): { from: Date; to: Date } {
  const to = new Date()
  return { from: new Date(to.getTime() - 29 * DAY), to }
}
