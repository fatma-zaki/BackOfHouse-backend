import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { VerificationRow } from '@/features/verification/types/verification.types'

const HOUR = 60 * 60 * 1000

/** The review SLA as a short label and tone: due soon, overdue, or the decision. */
export function useSlaLabel() {
  const { t } = useTranslation()
  const [now] = useState(() => Date.now())
  return (row: VerificationRow): { label: string; tone: string } => {
    if (row.status === 'APPROVED') {
      return {
        label: t('verification.sla.decidedApproved'),
        tone: 'text-muted-foreground',
      }
    }
    if (row.status === 'REJECTED') {
      return {
        label: t('verification.sla.decidedRejected'),
        tone: 'text-muted-foreground',
      }
    }
    if (row.status === 'MORE_INFO') {
      return {
        label: t('verification.sla.waitingOnApplicant'),
        tone: 'text-muted-foreground',
      }
    }
    if (!row.dueAt) return { label: '', tone: '' }
    const hours = Math.round((new Date(row.dueAt).getTime() - now) / HOUR)
    if (hours < 0) {
      return {
        label: t('verification.sla.overdue', { count: Math.abs(hours) }),
        tone: 'text-destructive',
      }
    }
    return {
      label: t('verification.sla.dueIn', { count: hours }),
      tone: hours <= 6 ? 'text-warning' : 'text-success',
    }
  }
}
