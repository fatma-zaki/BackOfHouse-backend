import type { AuditFilters } from '@/features/audit/types/audit.types'

export const auditKeys = {
  all: ['audit'] as const,
  list: (filters: AuditFilters) => [...auditKeys.all, 'list', filters] as const,
}
