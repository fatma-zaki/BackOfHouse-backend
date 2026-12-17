import type { ClaimsTabId } from '@/features/claims-imports/types/claims-imports.types'

export const claimsImportsKeys = {
  all: ['claimsImports'] as const,
  claims: (tab: ClaimsTabId) =>
    [...claimsImportsKeys.all, 'claims', tab] as const,
  counts: () => [...claimsImportsKeys.all, 'counts'] as const,
  imports: () => [...claimsImportsKeys.all, 'imports'] as const,
  importJob: (id: string) => [...claimsImportsKeys.all, 'import', id] as const,
  importEvents: () => [...claimsImportsKeys.all, 'importEvents'] as const,
}
