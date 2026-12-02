import type {
  ModerationAction,
  ModerationContentTypeId,
  ModerationReport,
  ModerationStatusId,
  ModerationTabId,
} from '@/features/moderation/types/moderation.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

type ModerationCase = AdminSchema<'ModerationCase'>

export type ModerationFilters = {
  tab: ModerationTabId
  /** API target type, or 'all'. */
  targetType: string
  reason: string
}

const TAB_STATUS: Record<
  ModerationTabId,
  'OPEN' | 'AUTO_FLAGGED' | 'RESOLVED'
> = {
  open: 'OPEN',
  autoFlagged: 'AUTO_FLAGGED',
  resolved: 'RESOLVED',
}

/** API target type → the content badge. */
export const CONTENT_TYPE: Record<string, ModerationContentTypeId> = {
  OPPORTUNITY: 'listing',
  USER: 'profile',
  COMPANY: 'company',
  COMPANY_PROJECT: 'project',
  PROFILE_PROJECT: 'project',
}

const RESOLUTION_STATUS: Record<string, ModerationStatusId> = {
  WARNED: 'resolvedWarned',
  CONTENT_REMOVED: 'resolvedRemoved',
  ACCOUNT_SUSPENDED: 'resolvedSuspended',
  DISMISSED: 'resolvedDismissed',
}

function toReport(c: ModerationCase): ModerationReport {
  const autoFlagged = c.source === 'AUTO_FILTER'
  const statusId: ModerationStatusId =
    c.status === 'OPEN'
      ? autoFlagged
        ? 'autoFlagged'
        : 'open'
      : (RESOLUTION_STATUS[c.resolution ?? 'DISMISSED'] ?? 'resolvedDismissed')
  return {
    id: c.id,
    title: c.target?.title ?? '—',
    owner: c.target?.owner ?? null,
    targetType: c.target_type,
    contentTypeId: CONTENT_TYPE[c.target_type] ?? 'profile',
    reportCount: c.reports_count ?? 0,
    createdAt: c.created_at ?? null,
    statusId,
    autoFlagged,
    preview: c.target?.preview ?? null,
    reportReasons: (c.reasons ?? [])
      .map((r) => ({ reason: r.reason ?? 'OTHER', count: r.count ?? 0 }))
      .sort((a, b) => b.count - a.count),
    notes: (c.notes ?? []).map((n) => ({
      text: n.text ?? '',
      by: n.by ?? null,
    })),
    accountHistory: c.account_history ?? null,
  }
}

/** One tab of `GET /moderation/cases` (moderation.view), newest first. */
export async function getModerationCases(
  filters: ModerationFilters,
): Promise<ModerationReport[]> {
  const params: Record<string, string | number> = {
    status: TAB_STATUS[filters.tab],
    page_size: 100,
  }
  if (filters.targetType !== 'all') params.target_type = filters.targetType
  if (filters.reason !== 'all') params.reason = filters.reason
  const { data } = await adminApi.get<{ data: ModerationCase[] }>(
    '/moderation/cases',
    { params },
  )
  return data.data.map(toReport)
}

/** Totals per tab, from each status's page meta. */
export async function getModerationCounts(): Promise<
  Record<ModerationTabId, number>
> {
  const tabs = Object.keys(TAB_STATUS) as ModerationTabId[]
  const totals = await Promise.all(
    tabs.map((tab) =>
      adminApi
        .get<{ meta: AdminSchema<'PageMeta'> }>('/moderation/cases', {
          params: { status: TAB_STATUS[tab], page_size: 1 },
        })
        .then((response) => response.data.meta.total),
    ),
  )
  return Object.fromEntries(tabs.map((tab, i) => [tab, totals[i]])) as Record<
    ModerationTabId,
    number
  >
}

/**
 * `POST /moderation/cases/{id}/actions` (moderation.act). `message` is shown to the
 * account owner for warn, remove and suspend.
 */
export async function actOnCase(
  id: string,
  action: ModerationAction,
  message?: string,
): Promise<void> {
  await adminApi.post(`/moderation/cases/${id}/actions`, {
    action,
    ...(message ? { message } : {}),
  })
}
