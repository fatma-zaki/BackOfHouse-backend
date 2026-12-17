import { useTranslation } from 'react-i18next'
import { ListSkeleton } from '@/components/shared/list-skeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ClaimsImportsImportStatusBadge } from '@/features/claims-imports/components/claims-imports-import-status-badge'
import type { ImportJob } from '@/features/claims-imports/types/claims-imports.types'
import { cn } from '@/lib/utils'

type ClaimsImportsRecentImportsCardProps = {
  rows: readonly ImportJob[]
  isLoading?: boolean
  onOpen: (job: ImportJob) => void
}

export function ClaimsImportsRecentImportsCard({
  rows,
  isLoading = false,
  onOpen,
}: ClaimsImportsRecentImportsCardProps) {
  const { t, i18n } = useTranslation()
  const number = (value: number) => value.toLocaleString(i18n.language)

  const detail = (job: ImportJob) => {
    switch (job.status) {
      case 'PREVIEW_READY':
        return t('claimsImports.importDetails.previewReady', {
          ready: number(job.ready_rows),
          total: number(job.total_rows),
        })
      case 'PROCESSING':
      case 'VALIDATING':
        return t('claimsImports.importDetails.processing', {
          done: number(job.processed_rows),
          total: number(job.total_rows),
        })
      case 'FAILED':
        return t('claimsImports.importDetails.failed', { errors: number(job.error_count) })
      default:
        return t('claimsImports.importDetails.done', {
          added: number(job.added),
          skipped: number(job.skipped),
        })
    }
  }

  return (
    <Card className="min-w-0 shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-bold">{t('claimsImports.recentImports.title')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {isLoading ? (
          <ListSkeleton rows={3} showAvatar={false} showMeta label={t('claimsImports.states.loadingImports')} />
        ) : rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t('claimsImports.states.emptyImports')}</p>
        ) : (
          rows.map((job) => {
            const percent =
              job.total_rows > 0 ? Math.round((Math.min(job.processed_rows, job.total_rows) / job.total_rows) * 100) : 0
            const processing = job.status === 'PROCESSING'
            return (
              <div key={job.id} className="flex flex-col gap-2 border-b border-border pb-4 last:border-b-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-foreground" dir="auto">
                      {job.file_name}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {t(`claimsImports.kinds.${job.kind}`)} · {job.created_by}
                    </p>
                  </div>
                  <ClaimsImportsImportStatusBadge status={job.status} />
                </div>
                {job.status !== 'PREVIEW_READY' && job.status !== 'FAILED' ? (
                  <div
                    className={cn('h-2 w-full overflow-hidden rounded-full', processing ? 'bg-info/20' : 'bg-muted')}
                    role="progressbar"
                    aria-valuenow={percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={t('claimsImports.recentImports.progress', { percent })}
                  >
                    <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">{detail(job)}</p>
                  {job.status === 'PREVIEW_READY' || job.error_count > 0 ? (
                    <Button
                      type="button"
                      variant="link"
                      className="h-auto p-0 text-xs font-bold text-primary"
                      onClick={() => onOpen(job)}
                    >
                      {job.status === 'PREVIEW_READY'
                        ? t('claimsImports.recentImports.reviewPreview')
                        : t('claimsImports.recentImports.viewErrors', { count: job.error_count })}
                    </Button>
                  ) : null}
                </div>
              </div>
            )
          })
        )}
      </CardContent>
    </Card>
  )
}
