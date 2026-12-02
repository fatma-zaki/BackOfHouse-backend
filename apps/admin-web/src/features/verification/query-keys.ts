import type { VerificationTabId } from '@/features/verification/types/verification.types'

export const verificationKeys = {
  all: ['verification'] as const,
  list: (tab: VerificationTabId) =>
    [...verificationKeys.all, 'list', tab] as const,
  counts: () => [...verificationKeys.all, 'counts'] as const,
  detail: (id: string) => [...verificationKeys.all, 'detail', id] as const,
}
