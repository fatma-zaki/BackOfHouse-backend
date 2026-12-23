export const BROADCAST_STATUSES = ['DRAFT', 'SCHEDULED', 'SENDING', 'SENT', 'CANCELLED'] as const;
export type BroadcastStatus = (typeof BROADCAST_STATUSES)[number];

export const BROADCAST_CHANNELS = ['PUSH', 'EMAIL', 'IN_APP'] as const;
export type BroadcastChannel = (typeof BROADCAST_CHANNELS)[number];

export type BroadcastAction = 'schedule' | 'cancel' | 'dispatch' | 'finish';

const MOVES: Record<BroadcastAction, Partial<Record<BroadcastStatus, BroadcastStatus>>> = {
  // A scheduled broadcast can be moved to another time (or now) until it starts sending.
  schedule: { DRAFT: 'SCHEDULED', SCHEDULED: 'SCHEDULED' },
  cancel: { SCHEDULED: 'CANCELLED' },
  dispatch: { SCHEDULED: 'SENDING' },
  finish: { SENDING: 'SENT' },
};

/** The status after `action`, or null when the move is not allowed. */
export function nextBroadcastStatus(from: BroadcastStatus, action: BroadcastAction): BroadcastStatus | null {
  return MOVES[action][from] ?? null;
}

export interface BroadcastText {
  title: { en: string; ar: string };
  body: { en: string; ar: string };
}

/** Fields a broadcast still needs before it can be scheduled (both languages, a channel). */
export function missingForSchedule(
  text: BroadcastText,
  channels: readonly BroadcastChannel[],
): Record<string, string[]> {
  const gaps: Record<string, string[]> = {};
  for (const part of ['title', 'body'] as const) {
    for (const locale of ['en', 'ar'] as const) {
      if (text[part][locale].trim() === '') gaps[`${part}.${locale}`] = ['is required before scheduling'];
    }
  }
  if (channels.length === 0) gaps.channels = ['must have at least one channel'];
  return gaps;
}

/** Recipients per outbox event: keeps each event small and each delivery batch short. */
export const RECIPIENTS_PER_BATCH = 500;

/** Splits `ids` into batches of `size`. */
export function batches<T>(ids: readonly T[], size = RECIPIENTS_PER_BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < ids.length; i += size) out.push(ids.slice(i, i + size));
  return out;
}
