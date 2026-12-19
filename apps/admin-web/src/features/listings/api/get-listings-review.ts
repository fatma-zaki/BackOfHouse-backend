import type {
  ApiOpportunity,
  ApiOpportunityType,
  ListingFact,
  ListingStatusId,
  ListingSubmission,
  ListingsSortId,
  ListingsTabId,
  ListingTone,
  ListingTypeId,
  ReviewReason,
} from '@/features/listings/types/listings.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

export type ListingsFilters = {
  tab: ListingsTabId
  type: ApiOpportunityType | 'all'
  city: string
  companyId: string
  sort: ListingsSortId
}

export const TAB_STATUS: Record<ListingsTabId, ApiOpportunity['status']> = {
  pending: 'IN_REVIEW',
  changesRequested: 'CHANGES_REQUESTED',
  live: 'PUBLISHED',
  rejected: 'REJECTED',
  closed: 'CLOSED',
}

const TYPE_ID: Record<ApiOpportunityType, ListingTypeId> = {
  JOB: 'job',
  CO_OP: 'coop',
  PROJECT: 'project',
  VOLUNTEERING: 'volunteer',
  SUPPLIER_REQUEST: 'supplier',
}

const TYPE_TONE: Record<ListingTypeId, ListingTone> = {
  job: 'violet',
  coop: 'info',
  project: 'info',
  volunteer: 'success',
  supplier: 'warning',
}

const STATUS_TONE: Record<ListingStatusId, ListingTone> = {
  pending: 'violet',
  resubmitted: 'info',
  autoFlagged: 'danger',
  revision: 'info',
  changesRequested: 'warning',
  live: 'success',
  rejected: 'danger',
  closed: 'neutral',
}

function statusOf(o: ApiOpportunity): ListingStatusId {
  // A live listing with an update waiting for review sits in the queue as a revision.
  if (o.is_revision && o.revision?.status === 'IN_REVIEW') return 'revision'
  switch (o.status) {
    case 'IN_REVIEW':
      return o.auto_flagged
        ? 'autoFlagged'
        : o.resubmitted
          ? 'resubmitted'
          : 'pending'
    case 'CHANGES_REQUESTED':
      return 'changesRequested'
    case 'PUBLISHED':
      return 'live'
    case 'REJECTED':
      return 'rejected'
    default:
      return 'closed'
  }
}

function money(
  range: AdminSchema<'MoneyRange'> | null | undefined,
  language: string,
) {
  if (!range) return null
  const fmt = (n: number) => n.toLocaleString(language)
  const { min, max } = range
  const amount =
    min != null && max != null
      ? `${fmt(min)}–${fmt(max)}`
      : min != null
        ? fmt(min)
        : max != null
          ? fmt(max)
          : null
  if (amount) return `${amount} SAR${range.note ? ` · ${range.note}` : ''}`
  return range.note ?? null
}

/** Anything the API sends as a change value, as short text. */
function text(value: unknown): string {
  if (value == null || value === '') return '—'
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value)
  return JSON.stringify(value)
}

export function toListing(
  o: ApiOpportunity,
  language: string,
): ListingSubmission {
  const typeId = TYPE_ID[o.type]
  const statusId = statusOf(o)
  const facts: (ListingFact | null)[] = [
    o.pay ? { labelKey: 'pay', value: money(o.pay, language) ?? '—' } : null,
    o.working_hours
      ? { labelKey: 'workingHours', value: o.working_hours }
      : null,
    o.setup ? { labelKey: 'setup', value: o.setup } : null,
    o.employment ? { labelKey: 'employment', value: o.employment } : null,
    o.contract_length
      ? { labelKey: 'contractLength', value: o.contract_length }
      : null,
    o.closes_at ? { labelKey: 'closes', value: o.closes_at } : null,
    o.supplier?.budget
      ? { labelKey: 'budget', value: money(o.supplier.budget, language) ?? '—' }
      : null,
    o.supplier?.respond_by
      ? { labelKey: 'respondBy', value: o.supplier.respond_by }
      : null,
    o.applications_count != null
      ? {
          labelKey: 'applications',
          value: o.applications_count.toLocaleString(language),
        }
      : null,
  ]

  return {
    id: o.id,
    title: o.title,
    companyId: o.company?.id ?? null,
    companyName: o.company?.name ?? '—',
    companyVerified: o.company?.verified ?? false,
    typeId,
    apiType: o.type,
    typeTone: TYPE_TONE[typeId],
    city: o.city ?? null,
    submittedAt: o.submitted_at ?? null,
    reviewDueAt: o.review_due_at ?? null,
    slaState: o.sla_state ?? null,
    statusId,
    statusTone: STATUS_TONE[statusId],
    open: o.status === 'IN_REVIEW' || statusId === 'revision',
    summary: o.summary ?? null,
    description: o.description ?? '',
    requirements: o.requirements ?? [],
    facts: facts.filter((fact): fact is ListingFact => fact !== null),
    checks: (o.checks ?? []).map((c) => ({
      key: c.key,
      result: c.result,
      message: c.message,
    })),
    history: (o.history ?? []).map((h) => ({
      id: h.id ?? '',
      decision: h.decision ?? 'APPROVED',
      reviewer: h.reviewer?.name ?? null,
      message: h.message ?? null,
      createdAt: h.created_at ?? null,
    })),
    changes: (o.revision?.changes ?? []).map((c) => ({
      field: c.field,
      before: text(c.before),
      after: text(c.after),
    })),
  }
}

const PAGE_SIZE = 100

/** One tab of `GET /opportunities` (opportunities.view): the queue is oldest deadline first. */
export async function getListings(
  filters: ListingsFilters,
  language: string,
): Promise<ListingSubmission[]> {
  const params: Record<string, string | number> = {
    status: TAB_STATUS[filters.tab],
    page_size: PAGE_SIZE,
    sort:
      filters.sort === 'newest'
        ? '-created_at'
        : filters.tab === 'pending'
          ? 'review_due_at'
          : 'created_at',
  }
  if (filters.type !== 'all') params.type = filters.type
  if (filters.city !== 'all') params.city = filters.city
  if (filters.companyId !== 'all') params.company_id = filters.companyId

  const { data } = await adminApi.get<{ data: ApiOpportunity[] }>(
    '/opportunities',
    { params },
  )
  return data.data.map((o) => toListing(o, language))
}

/** Totals per tab, from each status's page meta. */
export async function getListingCounts(): Promise<
  Record<ListingsTabId, number>
> {
  const tabs = Object.keys(TAB_STATUS) as ListingsTabId[]
  const totals = await Promise.all(
    tabs.map((tab) =>
      adminApi
        .get<{ meta: AdminSchema<'PageMeta'> }>('/opportunities', {
          params: { status: TAB_STATUS[tab], page_size: 1 },
        })
        .then((response) => response.data.meta.total),
    ),
  )
  return Object.fromEntries(tabs.map((tab, i) => [tab, totals[i]])) as Record<
    ListingsTabId,
    number
  >
}

/** `POST /opportunities/{id}/approve` (opportunities.review): publishes it, or puts the revision live. */
export async function approveListing(id: string): Promise<void> {
  await adminApi.post(`/opportunities/${id}/approve`, {})
}

/**
 * Request changes or reject (opportunities.review). `message` goes to the company
 * as from "Back of House", never with the reviewer's name.
 */
export async function reviewListing(
  id: string,
  decision: 'request-changes' | 'reject',
  body: { reasons: ReviewReason[]; message: string },
): Promise<void> {
  await adminApi.post(`/opportunities/${id}/${decision}`, body)
}

/** `POST /opportunities/{id}/close` (opportunities.review): takes a live listing down. */
export async function closeListing(id: string, reason: string): Promise<void> {
  await adminApi.post(`/opportunities/${id}/close`, { reason })
}
