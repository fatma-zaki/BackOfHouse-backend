import type {
  AudienceField,
  AudienceOp,
  AudienceRule,
  AudienceRules,
  Broadcast,
  BroadcastDraft,
  BroadcastInput,
  DraftRule,
} from '@/features/broadcasts/types/broadcasts.types'
import { AUDIENCE_FIELD_OPS } from '@/features/broadcasts/types/broadcasts.types'

let counter = 0
const nextKey = () => `rule-${(counter += 1)}`

export function emptyDraft(): BroadcastDraft {
  return {
    id: null,
    status: null,
    title: { en: '', ar: '' },
    body: { en: '', ar: '' },
    channels: ['PUSH'],
    match: 'ALL',
    rules: [],
    marketing: false,
    sendAt: null,
  }
}

/** A new rule for `field`, with its first operator and an empty value of the right shape. */
export function newRule(field: AudienceField): DraftRule {
  const op = (AUDIENCE_FIELD_OPS[field] ?? ['IS'])[0]
  return { key: nextKey(), field, op, value: initialValue(field) }
}

function initialValue(field: AudienceField): unknown {
  switch (field) {
    case 'CITY':
    case 'INTERESTS':
    case 'FOLLOWS_COMPANY':
      return []
    case 'ACCOUNT_TYPE':
      return 'INDIVIDUAL'
    case 'IS_STUDENT':
    case 'VERIFIED':
    case 'COMPANY_VERIFIED':
      return true
    case 'POINTS_GTE':
      return 100
    case 'JOINED_AFTER':
      return ''
  }
}

/** A list value keeps one item when the operator takes one (IS, IS_NOT). */
export function withOp(rule: DraftRule, op: AudienceOp): DraftRule {
  if (Array.isArray(rule.value) && op !== 'ANY_OF') {
    return { ...rule, op, value: rule.value.slice(0, 1) }
  }
  return { ...rule, op }
}

/** Whether the rule has a value the server will accept. */
export function isRuleComplete(rule: AudienceRule): boolean {
  if (Array.isArray(rule.value)) return rule.value.length > 0
  if (rule.field === 'JOINED_AFTER') {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(rule.value))
  }
  if (rule.field === 'POINTS_GTE') {
    return Number.isInteger(rule.value) && (rule.value as number) >= 0
  }
  return rule.value !== undefined && rule.value !== ''
}

/** The rules as sent: incomplete ones are left out. */
export function audienceOf(draft: BroadcastDraft): AudienceRules {
  return {
    match: draft.match,
    rules: draft.rules
      .filter(isRuleComplete)
      .map(({ field, op, value }) => ({ field, op, value })),
  }
}

export function toInput(draft: BroadcastDraft): BroadcastInput {
  return {
    title: { en: draft.title.en.trim(), ar: draft.title.ar.trim() },
    body: { en: draft.body.en.trim(), ar: draft.body.ar.trim() },
    channels: draft.channels,
    audience: audienceOf(draft),
    marketing: draft.marketing,
  }
}

/** `YYYY-MM-DDTHH:mm` in the browser's time for a `datetime-local` input. */
export function toLocalInput(iso: string): string {
  const date = new Date(iso)
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

export function draftFromBroadcast(b: Broadcast): BroadcastDraft {
  return {
    id: b.id,
    status: b.status,
    title: { en: b.title.en ?? '', ar: b.title.ar ?? '' },
    body: { en: b.body.en ?? '', ar: b.body.ar ?? '' },
    channels: [...b.channels],
    match: b.audience.match ?? 'ALL',
    rules: b.audience.rules.map((rule) => ({ ...rule, key: nextKey() })),
    marketing: b.marketing,
    sendAt:
      b.status === 'SCHEDULED' && b.scheduled_at
        ? toLocalInput(b.scheduled_at)
        : null,
  }
}

/** Which languages still need text before scheduling. */
export function missingLanguages(draft: BroadcastDraft): ('en' | 'ar')[] {
  return (['en', 'ar'] as const).filter(
    (locale) =>
      draft.title[locale].trim() === '' || draft.body[locale].trim() === '',
  )
}

/** Title in the UI language, falling back to the other one. */
export function titleOf(b: Broadcast, arabic: boolean): string {
  const { en = '', ar = '' } = b.title
  return (arabic ? ar || en : en || ar) || '—'
}
