/**
 * Rewards rules that need no database (BQ-76: points are spent on redeem). A reward is
 * redeemed only while it is available and in stock, and only with enough points; the
 * level is never lowered by spending (see points.ts).
 */
import { randomInt } from 'node:crypto';

export const REWARD_CATEGORIES = ['LEARN', 'ATTEND', 'CAREER', 'COMMUNITY'] as const;
export type RewardCategory = (typeof REWARD_CATEGORIES)[number];

/** HIGHLIGHT is a Profile Highlight: a points reward, never verification or paid placement. */
export const REWARD_KINDS = ['COURSE', 'TICKET', 'HIGHLIGHT', 'REPORT', 'COMMUNITY'] as const;
export type RewardKind = (typeof REWARD_KINDS)[number];

export const REDEMPTION_STATUSES = ['PENDING_FULFILMENT', 'FULFILLED', 'CANCELLED'] as const;
export type RedemptionStatus = (typeof REDEMPTION_STATUSES)[number];

/** Why a reward cannot be redeemed right now, most fundamental first; null when it can. */
export function redemptionRefusal(
  reward: { available: boolean; stock: number | null; cost: number; requiredLevel: number | null },
  member: { balance: number; level: number },
): 'REWARD_UNAVAILABLE' | 'LEVEL_TOO_LOW' | 'OUT_OF_STOCK' | 'INSUFFICIENT_POINTS' | null {
  if (!reward.available) return 'REWARD_UNAVAILABLE';
  if (reward.requiredLevel !== null && member.level < reward.requiredLevel) return 'LEVEL_TOO_LOW';
  if (reward.stock !== null && reward.stock <= 0) return 'OUT_OF_STOCK';
  if (member.balance < reward.cost) return 'INSUFFICIENT_POINTS';
  return null;
}

/**
 * contracts/app `PointsSummary.next_benefit_at`: the cheapest redeemable reward the member
 * cannot afford yet, or `fallback` (the next level's target) when there is none.
 */
export function nextBenefitAt(costs: readonly number[], balance: number, fallback: number): number {
  const above = costs.filter((c) => c > balance);
  return above.length > 0 ? Math.min(...above) : fallback;
}

/** No 0/O, 1/I/L: codes are read aloud and typed in. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** A redemption code like `BOH-7K2Q-94XM` (contracts/app `Redemption.code`). */
export function redemptionCode(pick: (max: number) => number = randomInt): string {
  const group = () => Array.from({ length: 4 }, () => CODE_ALPHABET[pick(CODE_ALPHABET.length)]).join('');
  return `BOH-${group()}-${group()}`;
}
