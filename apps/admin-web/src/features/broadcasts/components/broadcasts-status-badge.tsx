import { useTranslation } from 'react-i18next'
import {
  StatusBadge,
  type StatusBadgeStatus,
} from '@/components/shared/status-badge'
import type { BroadcastStatus } from '@/features/broadcasts/types/broadcasts.types'

const STATUS_MAP: Record<BroadcastStatus, StatusBadgeStatus> = {
  DRAFT: 'neutral',
  SCHEDULED: 'info',
  SENDING: 'info',
  SENT: 'success',
  CANCELLED: 'neutral',
}

export function BroadcastsStatusBadge({ status }: { status: BroadcastStatus }) {
  const { t } = useTranslation()

  return (
    <StatusBadge
      status={STATUS_MAP[status]}
      className="h-6 rounded-full px-2.5 text-[11px] font-bold"
    >
      {t(`broadcasts.statuses.${status}`)}
    </StatusBadge>
  )
}
