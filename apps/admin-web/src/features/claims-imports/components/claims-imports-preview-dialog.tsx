import { Download, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { downloadUrl } from '@/features/claims-imports/api/imports-api'
import { ClaimsImportsImportStatusBadge } from '@/features/claims-imports/components/claims-imports-import-status-badge'
import type { ImportJob } from '@/features/claims-imports/types/claims-imports.types'

type ClaimsImportsPreviewDialogProps = {
  job: ImportJob | null
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  confirming: boolean
}

function cell(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value)) return value.join(', ')
  return String(value)
}

/** The checked rows of an import before it is confirmed (or its result afterwards). */
export function ClaimsImportsPreviewDialog({
  job,
  onOpenChange,
  onConfirm,
  confirming,
}: ClaimsImportsPreviewDialogProps) {
  const { t, i18n } = useTranslation()
  const number = (value: number) => value.toLocaleString(i18n.language)
  const ready = job?.ready_rows ?? 0
  const columns = job
    ? [...new Set(job.preview.flatMap((row) => Object.keys(row)))].filter((key) => key !== 'row')
    : []

  return (
    <Dialog open={job !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl" closeLabel={t('claimsImports.dialogs.close')}>
        {job ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                {job.file_name}
                <ClaimsImportsImportStatusBadge status={job.status} />
              </DialogTitle>
              <DialogDescription>
                {job.status === 'PREVIEW_READY'
                  ? t('claimsImports.preview.description', {
                      kind: t(`claimsImports.kinds.${job.kind}`),
                      ready: number(ready),
                      refused: number(job.total_rows - job.ready_rows),
                    })
                  : t('claimsImports.preview.result', {
                      added: number(job.added),
                      skipped: number(job.skipped),
                      total: number(job.total_rows),
                    })}
              </DialogDescription>
            </DialogHeader>

            {job.preview.length > 0 ? (
              <section className="space-y-2">
                <h3 className="text-xs font-bold text-muted-foreground">
                  {t('claimsImports.preview.rowsTitle', { count: job.preview.length })}
                </h3>
                <div className="max-h-64 overflow-auto rounded-lg border border-border">
                  <table className="w-full min-w-max text-start text-xs">
                    <thead className="sticky top-0 bg-muted">
                      <tr>
                        <th className="px-2.5 py-2 text-start font-bold">{t('claimsImports.preview.row')}</th>
                        {columns.map((column) => (
                          <th key={column} className="px-2.5 py-2 text-start font-bold" dir="ltr">
                            {column}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {job.preview.map((row, index) => (
                        <tr key={index} className="border-t border-border">
                          <td className="px-2.5 py-1.5 tabular-nums text-muted-foreground">{cell(row.row)}</td>
                          {columns.map((column) => (
                            <td key={column} className="max-w-56 truncate px-2.5 py-1.5" dir="auto">
                              {cell(row[column])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : null}

            {job.errors.length > 0 ? (
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-muted-foreground">
                    {t('claimsImports.preview.errorsTitle', { count: job.error_count })}
                  </h3>
                  {job.error_report_url ? (
                    <Button
                      type="button"
                      variant="link"
                      className="h-auto p-0 text-xs font-bold"
                      onClick={() =>
                        downloadUrl(job.error_report_url as string, `${job.file_name.replace(/\.csv$/i, '')}-errors.csv`)
                      }
                    >
                      <Download className="size-3.5" aria-hidden="true" />
                      {t('claimsImports.recentImports.downloadErrorReport')}
                    </Button>
                  ) : null}
                </div>
                <ul className="max-h-40 space-y-1 overflow-auto rounded-lg border border-border p-2 text-xs" dir="ltr">
                  {job.errors.map((error, index) => (
                    <li key={index} className="flex gap-2">
                      <span className="shrink-0 font-bold tabular-nums text-muted-foreground">
                        {t('claimsImports.preview.rowNumber', { row: error.row })}
                      </span>
                      <span className="min-w-0 break-words">{error.message}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('claimsImports.dialogs.close')}
              </Button>
              {job.status === 'PREVIEW_READY' ? (
                <Button type="button" disabled={confirming} onClick={onConfirm}>
                  {confirming ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                  {t('claimsImports.preview.confirm', { count: ready })}
                </Button>
              ) : null}
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
