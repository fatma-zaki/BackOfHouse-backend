import { format } from 'date-fns'
import { initialsOf } from '@/features/auth/lib/roles'
import type {
  ApplicationAvatarTone,
  ApplicationListingTypeId,
  ApplicationRow,
  ApplicationsDashboardData,
  ApplicationsKpiMetric,
  ApplicationsTabId,
  ApplicationStatusId,
} from '@/features/applications/types/applications.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

type ApplicationAdmin = AdminSchema<'ApplicationAdmin'>
type ApiStatus = ApplicationAdmin['status']
type ApiType = NonNullable<NonNullable<ApplicationAdmin['opportunity']>['type']>

export type ApplicationsFilters = {
  from: Date
  to: Date
  tab: ApplicationsTabId
  type: ApiType | 'all'
  companyId: string
  page: number
  pageSize: number
}

const TAB_STATUS: Record<Exclude<ApplicationsTabId, 'all'>, ApiStatus> = {
  applied: 'APPLIED',
  inReview: 'IN_REVIEW',
  shortlisted: 'SHORTLISTED',
  selected: 'SELECTED',
  notSelected: 'NOT_SELECTED',
}

const STATUS_ID: Record<ApiStatus, ApplicationStatusId> = {
  APPLIED: 'applied',
  IN_REVIEW: 'inReview',
  SHORTLISTED: 'shortlisted',
  SELECTED: 'selected',
  NOT_SELECTED: 'notSelected',
  WITHDRAWN: 'withdrawn',
}

const TYPE_ID: Record<ApiType, ApplicationListingTypeId> = {
  JOB: 'job',
  CO_OP: 'coop',
  PROJECT: 'project',
  VOLUNTEERING: 'volunteer',
  SUPPLIER_REQUEST: 'supplier',
}

const TONES: readonly ApplicationAvatarTone[] = [
  'violet',
  'sky',
  'mint',
  'amber',
  'rose',
]

function toneFor(id: string): ApplicationAvatarTone {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return TONES[Math.abs(hash) % TONES.length]
}

function toRow(application: ApplicationAdmin): ApplicationRow {
  const applicant = application.applicant
  const name = applicant?.full_name ?? '—'
  return {
    id: application.id,
    reference: application.reference ?? '',
    applicantId: applicant?.id ?? null,
    applicantName: name,
    initials: initialsOf(name),
    avatarTone: toneFor(applicant?.id ?? application.id),
    applicantCity: applicant?.city ?? null,
    isStudent: applicant?.is_student ?? false,
    headline: applicant?.headline ?? null,
    listingTitle: application.opportunity?.title ?? '—',
    companyId: application.opportunity?.company?.id ?? null,
    companyName: application.opportunity?.company?.name ?? '—',
    listingTypeId: TYPE_ID[application.opportunity?.type ?? 'JOB'],
    appliedAt: application.created_at ?? null,
    statusId: STATUS_ID[application.status],
    daysInStage: application.time_in_stage_days ?? null,
  }
}

/** Dates as the API wants them: Riyadh calendar days. */
const day = (date: Date) => format(date, 'yyyy-MM-dd')

function baseParams(
  filters: ApplicationsFilters,
): Record<string, string | number> {
  const params: Record<string, string | number> = {
    from: day(filters.from),
    to: day(filters.to),
  }
  if (filters.type !== 'all') params.type = filters.type
  if (filters.companyId !== 'all') params.company_id = filters.companyId
  return params
}

/** `GET /applications` (applications.view): one page, newest first. */
export async function getApplicationsDashboard(
  filters: ApplicationsFilters,
): Promise<ApplicationsDashboardData> {
  const params = {
    ...baseParams(filters),
    page: filters.page,
    page_size: filters.pageSize,
    sort: '-created_at',
    ...(filters.tab !== 'all' ? { status: TAB_STATUS[filters.tab] } : {}),
  }
  const { data } = await adminApi.get<{
    data: ApplicationAdmin[]
    meta: AdminSchema<'PageMeta'>
  }>('/applications', { params })
  return { applications: data.data.map(toRow), total: data.meta.total }
}

/**
 * The KPI cards for the same date range and filters: totals per status, from each
 * query's page meta (the API sends no KPIs for applications).
 */
export async function getApplicationsKpis(
  filters: ApplicationsFilters,
): Promise<ApplicationsKpiMetric[]> {
  const total = (status?: ApiStatus) =>
    adminApi
      .get<{ meta: AdminSchema<'PageMeta'> }>('/applications', {
        params: {
          ...baseParams(filters),
          page_size: 1,
          ...(status ? { status } : {}),
        },
      })
      .then((response) => response.data.meta.total)

  const [all, inReview, shortlisted, selected] = await Promise.all([
    total(),
    total('IN_REVIEW'),
    total('SHORTLISTED'),
    total('SELECTED'),
  ])
  return [
    { id: 'applications', value: all },
    { id: 'inReview', value: inReview },
    { id: 'shortlisted', value: shortlisted },
    { id: 'selected', value: selected },
  ]
}
