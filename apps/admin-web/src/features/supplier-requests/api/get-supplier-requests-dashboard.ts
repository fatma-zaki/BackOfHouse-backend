import { format } from 'date-fns'
import { initialsOf } from '@/features/auth/lib/roles'
import type {
  SupplierRequestCategoryTone,
  SupplierRequestFact,
  SupplierRequestResponse,
  SupplierRequestRow,
  SupplierRequestRowStatusId,
  SupplierRequestsDashboardData,
  SupplierRequestsTabId,
  SupplierResponseAvatarTone,
  SupplierResponseStatusId,
} from '@/features/supplier-requests/types/supplier-requests.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

type OpportunityAdmin = AdminSchema<'OpportunityAdmin'>
type SupplierResponse = AdminSchema<'SupplierResponse'>

export type SupplierRequestsFilters = {
  from: Date
  to: Date
  tab: SupplierRequestsTabId
  category: string
  city: string
}

const TAB_STATUS: Record<SupplierRequestsTabId, 'OPEN' | 'AWARDED' | 'CLOSED'> =
  {
    open: 'OPEN',
    awarded: 'AWARDED',
    closed: 'CLOSED',
  }

const CATEGORY_TONES: readonly SupplierRequestCategoryTone[] = [
  'amber',
  'violet',
  'info',
  'success',
  'warning',
]
const AVATAR_TONES: readonly SupplierResponseAvatarTone[] = [
  'violet',
  'sky',
  'mint',
  'amber',
  'rose',
]

function hashOf(value: string): number {
  let hash = 0
  for (const char of value) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return Math.abs(hash)
}

function money(
  range: AdminSchema<'MoneyRange'> | null | undefined,
  language: string,
) {
  if (!range) return null
  const fmt = (n: number) => n.toLocaleString(language)
  const amount =
    range.min != null && range.max != null
      ? `${fmt(range.min)}–${fmt(range.max)}`
      : range.min != null
        ? fmt(range.min)
        : range.max != null
          ? fmt(range.max)
          : null
  return amount ? `${amount} SAR` : (range.note ?? null)
}

function toRow(
  o: OpportunityAdmin,
  tab: SupplierRequestsTabId,
  barMax: number,
  language: string,
): SupplierRequestRow {
  const responses = o.applications_count ?? 0
  const statusId: SupplierRequestRowStatusId =
    tab === 'open' ? (responses === 0 ? 'noResponses' : 'open') : tab
  const supplier = o.supplier
  const facts: (SupplierRequestFact | null)[] = [
    supplier?.category
      ? { labelKey: 'category', value: supplier.category }
      : null,
    supplier?.budget
      ? { labelKey: 'budget', value: money(supplier.budget, language) ?? '—' }
      : null,
    supplier?.event_start
      ? {
          labelKey: 'eventDates',
          value:
            supplier.event_end && supplier.event_end !== supplier.event_start
              ? `${supplier.event_start} – ${supplier.event_end}`
              : supplier.event_start,
        }
      : null,
    o.city ? { labelKey: 'city', value: o.city } : null,
  ]
  const types = o.supplier_types ?? []
  return {
    id: o.id,
    title: o.title,
    companyName: o.company?.name ?? '—',
    supplierTypes: types,
    categoryTone:
      CATEGORY_TONES[
        hashOf(types[0] ?? supplier?.category ?? '') % CATEGORY_TONES.length
      ],
    city: o.city ?? null,
    lifecycleTab: tab,
    respondBy: supplier?.respond_by ?? o.closes_at ?? null,
    postedAt: o.published_at ?? null,
    responseCount: responses,
    responseBarMax: barMax,
    statusId,
    description: o.description ?? '',
    facts: facts.filter((fact): fact is SupplierRequestFact => fact !== null),
  }
}

const day = (date: Date) => format(date, 'yyyy-MM-dd')

/** `GET /supplier-requests` (suppliers.view): one tab, plus the KPI totals. */
export async function getSupplierRequestsDashboard(
  filters: SupplierRequestsFilters,
  language: string,
): Promise<SupplierRequestsDashboardData> {
  const params: Record<string, string | number> = {
    status: TAB_STATUS[filters.tab],
    from: day(filters.from),
    to: day(filters.to),
    page_size: 100,
  }
  if (filters.category !== 'all') params.category = filters.category
  if (filters.city !== 'all') params.city = filters.city

  const { data } = await adminApi.get<{
    data: OpportunityAdmin[]
    meta: AdminSchema<'PageMeta'>
    kpis?: AdminSchema<'Kpi'>[]
  }>('/supplier-requests', { params })

  const barMax = Math.max(1, ...data.data.map((o) => o.applications_count ?? 0))
  return {
    requests: data.data.map((o) => toRow(o, filters.tab, barMax, language)),
    total: data.meta.total,
    kpis: (data.kpis ?? []).map((kpi) => ({ key: kpi.key, value: kpi.value })),
  }
}

const RESPONSE_STATUS: Record<
  SupplierResponse['status'],
  SupplierResponseStatusId
> = {
  NEW: 'new',
  SHORTLISTED: 'shortlisted',
  DECLINED: 'declined',
  AWARDED: 'awarded',
  HIDDEN: 'hidden',
}

/** `GET /supplier-requests/{id}/responses`: who replied and where each stands. */
export async function getSupplierResponses(
  id: string,
): Promise<SupplierRequestResponse[]> {
  const { data } = await adminApi.get<{ data: SupplierResponse[] }>(
    `/supplier-requests/${id}/responses`,
  )
  return data.data.map((response) => ({
    id: response.id,
    supplierName: response.supplier.name,
    initials: initialsOf(response.supplier.name),
    avatarTone:
      AVATAR_TONES[hashOf(response.supplier.id) % AVATAR_TONES.length],
    statusId: RESPONSE_STATUS[response.status],
    verified: response.supplier.verified,
    createdAt: response.created_at ?? null,
    repliedInHours: response.replied_in_hours ?? null,
  }))
}
