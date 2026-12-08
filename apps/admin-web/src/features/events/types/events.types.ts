import type { AdminSchema } from '@/lib/admin-api'

export type EventsTabId = 'past' | 'upcoming' | 'drafts'

export const EVENTS_TAB_IDS: readonly EventsTabId[] = [
  'past',
  'upcoming',
  'drafts',
] as const

export type EventPointsStatusId =
  'upcoming' | 'awaitingCheckIns' | 'pointsAwarded' | 'partlyAwarded'

export type EventThumbGradient =
  'violet' | 'sky' | 'amber' | 'emerald' | 'rose' | 'slate'

export type ApiEvent = AdminSchema<'EventAdmin'>
export type EventInput = AdminSchema<'EventInput'>

export const EVENT_TYPES = [
  'CONFERENCE',
  'EXHIBITION',
  'WORKSHOP',
  'NETWORKING',
  'CONCERT',
  'FESTIVAL',
  'MEETUP',
] as const

/** A KPI from the API: `key` picks the label. */
export type EventsKpiMetric = {
  key: string
  value: number
}

/** An event from `GET /events`. */
export type EventRow = {
  id: string
  title: string
  titleEn: string
  titleAr: string
  descriptionEn: string
  descriptionAr: string
  type: string | null
  status: 'DRAFT' | 'PUBLISHED' | 'CANCELLED' | 'COMPLETED'
  venue: string | null
  city: string | null
  startsAt: string | null
  endsAt: string | null
  capacity: number | null
  registered: number
  verifiedAttendance: number
  checkInPercent: number
  pointsStatusId: EventPointsStatusId
  thumbGradient: EventThumbGradient
  coverUrl: string | null
  checkInMethod: 'QR_SCAN' | 'IMPORT' | null
  unmatchedScans: number
  pointsPerAttendee: number
}

export type EventsDashboardData = {
  kpis: readonly EventsKpiMetric[]
  events: readonly EventRow[]
}
