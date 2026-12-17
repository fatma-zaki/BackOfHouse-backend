import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useSession } from '@/app/providers/session'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { ErrorState } from '@/components/shared/error-state'
import {
  createExport,
  createScheduled,
  deleteScheduled,
  getExportDownload,
  setScheduledEnabled,
  toReportsDateRangeKey,
} from '@/features/reports/api/reports-api'
import { ReportsCatalog } from '@/features/reports/components/reports-catalog'
import { ReportsCustomExport } from '@/features/reports/components/reports-custom-export'
import { ReportsHeader } from '@/features/reports/components/reports-header'
import { ReportsRecent } from '@/features/reports/components/reports-recent'
import { ReportsScheduleDialog } from '@/features/reports/components/reports-schedule-dialog'
import { ReportsScheduled } from '@/features/reports/components/reports-scheduled'
import { reportsDefaultRange } from '@/features/reports/constants'
import { useCatalog, useExports, useScheduledExports } from '@/features/reports/hooks/use-reports'
import { reportsKeys } from '@/features/reports/query-keys'
import type {
  DataExport,
  Dataset,
  ExportFormat,
  ExportRequest,
  ReportsDateRange,
  ScheduledExport,
  ScheduledExportInput,
} from '@/features/reports/types/reports.types'
import { apiErrorCode, apiFieldErrors } from '@/lib/api-client'

export function ReportsDashboard() {
  const { t } = useTranslation()
  const { hasPermission } = useSession()
  const canExportContacts = hasPermission('exports.personal_data')
  const canSchedule = hasPermission('exports.schedule')
  const queryClient = useQueryClient()
  const [searchParams] = useSearchParams()

  const [range, setRange] = useState<ReportsDateRange>(() => reportsDefaultRange())
  const rangeKey = toReportsDateRangeKey(range)
  const catalog = useCatalog(rangeKey)
  const exportsList = useExports()
  const scheduled = useScheduledExports(canSchedule)

  const [pending, setPending] = useState<{ dataset: Dataset; format: ExportFormat } | null>(null)
  const [scheduling, setScheduling] = useState<Omit<ExportRequest, 'from' | 'to'> | null>(null)
  const [removing, setRemoving] = useState<ScheduledExport | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  const errorMessage = (error: unknown) => {
    switch (apiErrorCode(error)) {
      case 'PERSONAL_DATA_FORBIDDEN':
        return t('reports.errors.personalData')
      case 'EXPORT_EXPIRED':
        return t('reports.errors.expired')
      case 'INVALID_TRANSITION':
        return t('reports.errors.notReady')
      case 'VALIDATION_FAILED': {
        const detail = Object.values(apiFieldErrors(error)).flat()[0]
        return detail ? t('reports.errors.invalidWith', { detail }) : t('reports.errors.invalid')
      }
      default:
        return t('reports.errors.generic')
    }
  }
  const refreshExports = () => queryClient.invalidateQueries({ queryKey: reportsKeys.exports() })
  const refreshScheduled = () => queryClient.invalidateQueries({ queryKey: reportsKeys.scheduled() })

  const queueExport = useMutation({
    mutationFn: (request: ExportRequest) => createExport(request),
    onSuccess: () => {
      toast.success(t('reports.toasts.queued'))
      void refreshExports()
    },
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: () => setPending(null),
  })

  const saveSchedule = useMutation({
    mutationFn: (input: ScheduledExportInput) => createScheduled(input),
    onSuccess: (saved) => {
      toast.success(t('reports.toasts.scheduled', { title: saved.name }))
      setScheduling(null)
      void refreshScheduled()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const toggleSchedule = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => setScheduledEnabled(id, enabled),
    onSuccess: (saved) => {
      toast.success(t(saved.enabled ? 'reports.toasts.scheduleResumed' : 'reports.toasts.schedulePaused'))
      void refreshScheduled()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const removeSchedule = useMutation({
    mutationFn: (id: string) => deleteScheduled(id),
    onSuccess: () => {
      toast.message(t('reports.toasts.scheduleRemoved'))
      setRemoving(null)
      void refreshScheduled()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const download = async (item: DataExport) => {
    setDownloadingId(item.id)
    try {
      const file = await getExportDownload(item.id)
      const link = document.createElement('a')
      link.href = file.url
      link.download = file.fileName
      link.rel = 'noopener'
      link.click()
    } catch (error) {
      toast.error(errorMessage(error))
      void refreshExports()
    } finally {
      setDownloadingId(null)
    }
  }

  const exportNow = (request: Omit<ExportRequest, 'from' | 'to'>) =>
    queueExport.mutate({ ...request, from: rangeKey.from, to: rangeKey.to })

  return (
    <div className="flex flex-col gap-4">
      <ReportsHeader range={range} onRangeChange={setRange} />

      {!catalog.isPending && catalog.isError ? (
        <ErrorState
          title={t('reports.states.errorTitle')}
          description={t('reports.states.errorDescription')}
          onRetry={() => {
            void catalog.refetch()
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.75fr)_minmax(20rem,1fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            <ReportsCatalog
              catalog={catalog.data}
              isLoading={catalog.isPending}
              pending={pending}
              onDownload={(dataset, format) => {
                setPending({ dataset, format })
                exportNow({ dataset, format })
              }}
            />
            <ReportsRecent
              items={exportsList.data ?? []}
              isLoading={exportsList.isPending}
              canExportContacts={canExportContacts}
              highlightId={searchParams.get('export')}
              downloadingId={downloadingId}
              onDownload={(item) => {
                void download(item)
              }}
            />
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <ReportsCustomExport
              catalog={catalog.data}
              isLoading={catalog.isPending}
              canExportContacts={canExportContacts}
              canSchedule={canSchedule}
              generating={queueExport.isPending && pending === null}
              onGenerate={exportNow}
              onSchedule={setScheduling}
            />
            {canSchedule ? (
              <ReportsScheduled
                items={scheduled.data ?? []}
                isLoading={scheduled.isPending}
                busyId={
                  toggleSchedule.isPending
                    ? (toggleSchedule.variables?.id ?? null)
                    : removeSchedule.isPending
                      ? (removeSchedule.variables ?? null)
                      : null
                }
                onToggle={(item, enabled) => toggleSchedule.mutate({ id: item.id, enabled })}
                onRemove={setRemoving}
              />
            ) : null}
          </div>
        </div>
      )}

      <ReportsScheduleDialog
        key={scheduling ? `${scheduling.dataset}-${scheduling.format}` : 'closed'}
        request={scheduling}
        defaultName={scheduling ? t(`reports.datasets.${scheduling.dataset}.title`) : ''}
        saving={saveSchedule.isPending}
        onOpenChange={(open) => {
          if (!open) setScheduling(null)
        }}
        onSave={(input) => saveSchedule.mutate(input)}
      />

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null)
        }}
        title={t('reports.removeDialog.title')}
        description={t('reports.removeDialog.description', { name: removing?.name ?? '' })}
        confirmLabel={t('reports.removeDialog.confirm')}
        destructive
        isLoading={removeSchedule.isPending}
        onConfirm={() => {
          if (removing) removeSchedule.mutate(removing.id)
        }}
      />
    </div>
  )
}
