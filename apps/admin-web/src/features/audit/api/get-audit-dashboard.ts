import { format } from 'date-fns'
import type { AuditEntry, AuditFilters } from '@/features/audit/types/audit.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

const day = (date: Date) => format(date, 'yyyy-MM-dd')

/** `GET /audit-log` (audit.view): staff and system actions, newest first. */
export async function getAuditLog(
  filters: AuditFilters,
): Promise<{ entries: AuditEntry[]; total: number }> {
  const { data } = await adminApi.get<{
    data: AuditEntry[]
    meta: AdminSchema<'PageMeta'>
  }>('/audit-log', {
    params: {
      from: day(filters.from),
      to: day(filters.to),
      page: filters.page,
      page_size: filters.pageSize,
      ...(filters.category ? { category: filters.category } : {}),
      ...(filters.actorId !== 'all' ? { actor_id: filters.actorId } : {}),
      ...(filters.action !== 'all' ? { action: filters.action } : {}),
    },
  })
  return { entries: data.data, total: data.meta.total }
}

/** The team, for the "Admin" filter (`GET /team`, team.view). */
export async function getAuditActors(): Promise<{ id: string; name: string }[]> {
  const { data } = await adminApi.get<{ data: AdminSchema<'AdminUser'>[] }>(
    '/team',
  )
  return data.data
    .map((u) => ({ id: u.id, name: u.name }))
    .sort((a, b) => a.name.localeCompare(b.name))
}
