/**
 * Support working hours (D9): Sunday to Thursday, 09:00–17:00 Asia/Riyadh (UTC+3 all year).
 * Public holidays are not modelled yet.
 */
const RIYADH_OFFSET_MS = 3 * 3600_000;
const HOUR_MS = 3600_000;
const OPEN_HOUR = 9;
const CLOSE_HOUR = 17;
/** getUTCDay() of a Riyadh-shifted date: 0 Sunday … 4 Thursday. */
const WORKING_DAYS = new Set([0, 1, 2, 3, 4]);

/** First reply is due 4 working hours after the ticket is opened. */
export const FIRST_REPLY_WORKING_HOURS = 4;
/** A ticket is "due soon" within this long of its deadline. */
export const DUE_SOON_MS = HOUR_MS;

/** Riyadh wall-clock time as a UTC-based Date (so getUTC* read Riyadh fields). */
const toRiyadh = (at: Date) => new Date(at.getTime() + RIYADH_OFFSET_MS);
const fromRiyadh = (local: Date) => new Date(local.getTime() - RIYADH_OFFSET_MS);

function atHour(local: Date, hour: number): Date {
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), hour));
}

/** The instant `hours` working hours after `start`; time outside working hours does not count. */
export function addWorkingHours(start: Date, hours: number): Date {
  let local = toRiyadh(start);
  let remaining = hours * HOUR_MS;
  for (let guard = 0; guard < 400; guard += 1) {
    const open = atHour(local, OPEN_HOUR);
    const close = atHour(local, CLOSE_HOUR);
    if (WORKING_DAYS.has(local.getUTCDay()) && local < close) {
      const from = local < open ? open : local;
      const available = close.getTime() - from.getTime();
      if (remaining <= available) return fromRiyadh(new Date(from.getTime() + remaining));
      remaining -= available;
    }
    // Next day, at midnight Riyadh.
    local = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1));
  }
  throw new Error('addWorkingHours: no working time found');
}

export type SlaState = 'OK' | 'DUE_SOON' | 'OVERDUE';

/** contracts/admin `Ticket.sla_state`: only a ticket still waiting for its first reply can be late. */
export function slaState(
  ticket: { firstReplyDueAt: Date; firstRepliedAt: Date | null; status: string },
  now: Date,
): SlaState {
  if (ticket.firstRepliedAt || ticket.status === 'SOLVED' || ticket.status === 'CLOSED') return 'OK';
  const left = ticket.firstReplyDueAt.getTime() - now.getTime();
  if (left < 0) return 'OVERDUE';
  return left <= DUE_SOON_MS ? 'DUE_SOON' : 'OK';
}
