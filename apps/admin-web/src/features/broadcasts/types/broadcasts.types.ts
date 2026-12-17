import type { AdminSchema } from '@/lib/admin-api'

export type Broadcast = AdminSchema<'Broadcast'>
export type BroadcastInput = AdminSchema<'BroadcastInput'>
export type AudienceRules = AdminSchema<'AudienceRules'>
export type AudienceRule = AudienceRules['rules'][number]
export type AudienceField = AudienceRule['field']
export type AudienceOp = AudienceRule['op']

export type BroadcastChannel = Broadcast['channels'][number]
export type BroadcastStatus = Broadcast['status']
export type BroadcastEditorLocale = 'en' | 'ar'

export const BROADCAST_CHANNELS: readonly BroadcastChannel[] = [
  'PUSH',
  'EMAIL',
  'IN_APP',
]

/** Server limits (BroadcastInput). */
export const TITLE_MAX = 80
export const BODY_MAX = 500
export const MAX_RULES = 10

export const PROFILE_INTERESTS = [
  'TECH_INNOVATION',
  'MARKETING',
  'DESIGN',
  'BUSINESS',
  'NETWORKING',
  'PRODUCTION',
] as const

/** Fields the composer offers, in menu order, with the operators each accepts. */
export const AUDIENCE_FIELD_OPS: Partial<
  Record<AudienceField, readonly AudienceOp[]>
> = {
  CITY: ['IS', 'IS_NOT', 'ANY_OF'],
  ACCOUNT_TYPE: ['IS', 'IS_NOT'],
  INTERESTS: ['ANY_OF', 'IS_NOT'],
  IS_STUDENT: ['IS'],
  VERIFIED: ['IS'],
  COMPANY_VERIFIED: ['IS'],
  POINTS_GTE: ['GTE', 'LTE'],
  JOINED_AFTER: ['GTE', 'LTE'],
}

export const AUDIENCE_FIELDS = Object.keys(
  AUDIENCE_FIELD_OPS,
) as AudienceField[]

/** A rule being edited: a local id for React keys. */
export type DraftRule = AudienceRule & { key: string }

/** What the composer holds. */
export type BroadcastDraft = {
  id: string | null
  status: BroadcastStatus | null
  title: { en: string; ar: string }
  body: { en: string; ar: string }
  channels: BroadcastChannel[]
  match: 'ALL' | 'ANY'
  rules: DraftRule[]
  marketing: boolean
  /** `null` = send now. A local date-time (`YYYY-MM-DDTHH:mm`) otherwise. */
  sendAt: string | null
}

export type CityOption = { id: string; en: string; ar: string }
