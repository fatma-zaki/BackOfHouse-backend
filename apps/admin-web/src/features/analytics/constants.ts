import { startOfDay, subDays } from 'date-fns'

/** The default Analytics range: the last 30 days, today included (the API default). */
export function analyticsDefaultRange(now = new Date()): { from: Date; to: Date } {
  const to = startOfDay(now)
  return { from: subDays(to, 29), to }
}
