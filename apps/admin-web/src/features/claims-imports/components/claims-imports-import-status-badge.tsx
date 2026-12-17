import { useTranslation } from 'react-i18next'
import {
  StatusBadge,
  type StatusBadgeStatus,
} from '@/components/shared/status-badge'
import type { ImportStatus } from '@/features/claims-imports/types/claims-imports.types'

const STATUS_MAP: Record<ImportStatus, StatusBadgeStatus> = {
  VALIDATING: 'info',
  PREVIEW_READY: 'warning',
  PROCESSING: 'info',
  DONE: 'success',
  DONE_WITH_ERRORS: 'warning',
  FAILED: 'destructive',
  CANCELLED: 'neutral',
}

export function ClaimsImportsImportStatusBadge({
  status,
  className,
}: {
  status: ImportStatus
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <StatusBadge status={STATUS_MAP[status]} className={className}>
      {t(`claimsImports.importStatus.${status}`)}
    </StatusBadge>
  )
}
