import { startOfDay, subDays } from 'date-fns'

/** Days in the default Overview range: the last 30 days, today included. */
export const OVERVIEW_DEFAULT_DAYS = 30

export function overviewDefaultRange(now = new Date()): { from: Date; to: Date } {
  const to = startOfDay(now)
  return { from: subDays(to, OVERVIEW_DEFAULT_DAYS - 1), to }
}
