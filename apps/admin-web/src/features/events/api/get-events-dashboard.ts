import type {
  ApiEvent,
  EventInput,
  EventPointsStatusId,
  EventRow,
  EventsDashboardData,
  EventsTabId,
  EventThumbGradient,
} from '@/features/events/types/events.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

export type EventsFilters = {
  tab: EventsTabId
  city: string
}

const TAB_WHEN: Record<EventsTabId, 'PAST' | 'UPCOMING' | 'DRAFTS'> = {
  past: 'PAST',
  upcoming: 'UPCOMING',
  drafts: 'DRAFTS',
}

const POINTS_STATUS: Record<
  NonNullable<ApiEvent['points_status']>,
  EventPointsStatusId
> = {
  UPCOMING: 'upcoming',
  AWAITING_CHECK_INS: 'awaitingCheckIns',
  PARTLY_AWARDED: 'partlyAwarded',
  AWARDED: 'pointsAwarded',
}

const GRADIENTS: readonly EventThumbGradient[] = [
  'violet',
  'sky',
  'amber',
  'emerald',
  'rose',
]

function gradientFor(id: string): EventThumbGradient {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return GRADIENTS[Math.abs(hash) % GRADIENTS.length]
}

export function toEventRow(e: ApiEvent, language: string): EventRow {
  const registered = e.registered ?? 0
  const verified = e.checked_in ?? 0
  const titleEn = e.title_i18n?.en ?? e.title ?? ''
  const titleAr = e.title_i18n?.ar ?? ''
  return {
    id: e.id,
    title:
      (language.startsWith('ar') ? titleAr || titleEn : titleEn || titleAr) ||
      '—',
    titleEn,
    titleAr,
    descriptionEn: e.description_i18n?.en ?? '',
    descriptionAr: e.description_i18n?.ar ?? '',
    type: e.type ?? null,
    status: e.status ?? 'DRAFT',
    venue: e.venue ?? null,
    city: e.city ?? null,
    startsAt: e.starts_at ?? null,
    endsAt: e.ends_at ?? null,
    capacity: e.capacity ?? null,
    registered,
    verifiedAttendance: verified,
    checkInPercent:
      registered > 0 ? Math.round((verified / registered) * 100) : 0,
    pointsStatusId: POINTS_STATUS[e.points_status ?? 'UPCOMING'],
    thumbGradient: gradientFor(e.id),
    coverUrl: e.cover_url ?? null,
    checkInMethod: e.check_in_method ?? null,
    unmatchedScans: e.unmatched_scans ?? 0,
    pointsPerAttendee: e.points_for_attendance ?? 0,
  }
}

/** One tab of `GET /events` (events.view), plus the KPIs. */
export async function getEventsDashboard(
  filters: EventsFilters,
  language: string,
): Promise<EventsDashboardData> {
  const { data } = await adminApi.get<{
    data: ApiEvent[]
    kpis?: AdminSchema<'Kpi'>[]
  }>('/events', {
    params: {
      when: TAB_WHEN[filters.tab],
      page_size: 100,
      ...(filters.city !== 'all' ? { city: filters.city } : {}),
    },
  })
  return {
    events: data.data.map((e) => toEventRow(e, language)),
    kpis: (data.kpis ?? []).map((kpi) => ({ key: kpi.key, value: kpi.value })),
  }
}

/** Totals per tab, from each query's page meta. */
export async function getEventCounts(): Promise<Record<EventsTabId, number>> {
  const tabs = Object.keys(TAB_WHEN) as EventsTabId[]
  const totals = await Promise.all(
    tabs.map((tab) =>
      adminApi
        .get<{ meta: AdminSchema<'PageMeta'> }>('/events', {
          params: { when: TAB_WHEN[tab], page_size: 1 },
        })
        .then((response) => response.data.meta.total),
    ),
  )
  return Object.fromEntries(tabs.map((tab, i) => [tab, totals[i]])) as Record<
    EventsTabId,
    number
  >
}

export type AttendanceSummary = AdminSchema<'AttendanceSummary'>

/** `GET /events/{id}/attendance`: registered, verified, awarded, pending. */
export async function getAttendance(id: string): Promise<AttendanceSummary> {
  const { data } = await adminApi.get<{ data: AttendanceSummary }>(
    `/events/${id}/attendance`,
  )
  return data.data
}

/**
 * `POST /events/{id}/award-points` (points.award_events): one attendance entry per
 * verified attendee; safe to call again (already awarded ones are skipped).
 */
export async function awardPoints(
  id: string,
): Promise<{ awarded: number; skipped: number }> {
  const { data } = await adminApi.post<{
    data: { awarded?: number; skipped_already_awarded?: number }
  }>(`/events/${id}/award-points`)
  return {
    awarded: data.data.awarded ?? 0,
    skipped: data.data.skipped_already_awarded ?? 0,
  }
}

/** `POST /events` or `PATCH /events/{id}` (events.manage). Returns the event's id. */
export async function saveEvent(
  id: string | null,
  body: EventInput,
): Promise<string> {
  const { data } = id
    ? await adminApi.patch<{ data: ApiEvent }>(`/events/${id}`, body)
    : await adminApi.post<{ data: ApiEvent }>('/events', body)
  return data.data.id
}

/** Covers: JPEG or PNG, at most 5 MB (checked again by the API). */
export const MAX_COVER_BYTES = 5 * 1024 * 1024

/** `PUT /events/{id}/cover` (events.manage): uploads or replaces the cover. */
export async function uploadEventCover(id: string, file: File): Promise<void> {
  const form = new FormData()
  form.append('file', file)
  await adminApi.put(`/events/${id}/cover`, form)
}

/** `DELETE /events/{id}/cover` (events.manage). */
export async function removeEventCover(id: string): Promise<void> {
  await adminApi.delete(`/events/${id}/cover`)
}
