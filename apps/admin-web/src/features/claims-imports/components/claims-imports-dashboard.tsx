import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useSession } from '@/app/providers/session'
import { ErrorState } from '@/components/shared/error-state'
import {
  approveClaim,
  rejectClaim,
} from '@/features/claims-imports/api/get-claims-imports-dashboard'
import {
  confirmImport,
  downloadUrl,
  getImportTemplate,
  startImport,
  uploadImportFile,
} from '@/features/claims-imports/api/imports-api'
import { ClaimsImportsClaimDetailDialog } from '@/features/claims-imports/components/claims-imports-claim-detail-dialog'
import { ClaimsImportsHeader } from '@/features/claims-imports/components/claims-imports-header'
import { ClaimsImportsImportDataCard } from '@/features/claims-imports/components/claims-imports-import-data-card'
import { ClaimsImportsPageClaimsCard } from '@/features/claims-imports/components/claims-imports-page-claims-card'
import { ClaimsImportsPreviewDialog } from '@/features/claims-imports/components/claims-imports-preview-dialog'
import { ClaimsImportsRecentImportsCard } from '@/features/claims-imports/components/claims-imports-recent-imports-card'
import {
  useClaimCounts,
  useClaims,
} from '@/features/claims-imports/hooks/use-claims-imports-dashboard'
import {
  useImport,
  useImportEvents,
  useImports,
} from '@/features/claims-imports/hooks/use-imports'
import { claimsImportsKeys } from '@/features/claims-imports/query-keys'
import {
  IMPORT_KINDS,
  IMPORT_MAX_BYTES,
  type ClaimsTabId,
  type ImportKind,
} from '@/features/claims-imports/types/claims-imports.types'
import { apiErrorCode, apiFieldErrors } from '@/lib/api-client'

export function ClaimsImportsDashboard() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { hasPermission } = useSession()
  const canDecide = hasPermission('claims.decide')
  const canImport = hasPermission('imports.run')
  const canPickEvent = hasPermission('events.view')
  const allowedKinds = IMPORT_KINDS.filter(
    (kind) => kind !== 'USERS' || hasPermission('imports.users'),
  )
  const [openJobId, setOpenJobId] = useState<string | null>(null)
  const importsList = useImports(canImport)
  const openJob = useImport(openJobId)
  const importEvents = useImportEvents(canImport && canPickEvent)
  const [tab, setTab] = useState<ClaimsTabId>('open')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [viewId, setViewId] = useState<string | null>(null)

  const claims = useClaims(tab)
  const counts = useClaimCounts()
  const rows = claims.data ?? []
  const effectiveSelectedId =
    rows.find((row) => row.id === selectedId)?.id ?? rows[0]?.id ?? null
  const viewing = rows.find((row) => row.id === viewId) ?? null

  const decide = useMutation({
    mutationFn: ({ id, message }: { id: string; message?: string }) =>
      message === undefined ? approveClaim(id) : rejectClaim(id, message),
    onSuccess: async (_data, { message }) => {
      toast.success(
        t(
          message === undefined
            ? 'claimsImports.toasts.approved'
            : 'claimsImports.toasts.rejected',
        ),
      )
      setViewId(null)
      await queryClient.invalidateQueries({ queryKey: claimsImportsKeys.all })
    },
    onError: (error) => {
      const code = apiErrorCode(error)
      toast.error(
        code === 'INVALID_TRANSITION' || code === 'CONFLICT'
          ? t('claimsImports.errors.alreadyDecided')
          : t('claimsImports.errors.generic'),
      )
      void queryClient.invalidateQueries({ queryKey: claimsImportsKeys.all })
    },
  })

  const refreshImports = () =>
    queryClient.invalidateQueries({ queryKey: claimsImportsKeys.imports() })

  const importError = (error: unknown) => {
    switch (apiErrorCode(error)) {
      case 'FILE_TOO_LARGE':
        return t('claimsImports.importErrors.tooLarge')
      case 'FORBIDDEN':
        return t('claimsImports.importErrors.forbidden')
      case 'SERVICE_UNAVAILABLE':
        return t('claimsImports.importErrors.scanUnavailable')
      case 'VALIDATION_FAILED': {
        const fields = apiFieldErrors(error)
        const detail = Object.values(fields).flat()[0]
        return detail
          ? t('claimsImports.importErrors.invalidWith', { detail })
          : t('claimsImports.importErrors.invalid')
      }
      default:
        return t('claimsImports.importErrors.generic')
    }
  }

  const runImport = useMutation({
    mutationFn: async (input: { kind: ImportKind; file: File; eventId: string | null }) => {
      if (input.file.size > IMPORT_MAX_BYTES) throw new Error('too-large')
      const upload = await uploadImportFile(input.file)
      return startImport({ kind: input.kind, uploadId: upload.id, eventId: input.eventId })
    },
    onSuccess: (job) => {
      if (job.status === 'FAILED') toast.error(t('claimsImports.toasts.nothingToImport'))
      setOpenJobId(job.id)
      void refreshImports()
    },
    onError: (error) =>
      toast.error(
        error instanceof Error && error.message === 'too-large'
          ? t('claimsImports.importErrors.tooLarge')
          : importError(error),
      ),
  })

  const confirm = useMutation({
    mutationFn: (id: string) => confirmImport(id),
    onSuccess: () => {
      toast.success(t('claimsImports.toasts.importConfirmed'))
      setOpenJobId(null)
      void refreshImports()
    },
    onError: (error) => {
      toast.error(
        apiErrorCode(error) === 'INVALID_TRANSITION'
          ? t('claimsImports.importErrors.alreadyConfirmed')
          : importError(error),
      )
      void refreshImports()
    },
  })

  const downloadTemplate = async (kind: ImportKind) => {
    try {
      const template = await getImportTemplate(kind)
      downloadUrl(template.url, template.fileName)
    } catch (error) {
      toast.error(importError(error))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <ClaimsImportsHeader />

      {!claims.isPending && claims.isError ? (
        <ErrorState
          title={t('claimsImports.states.errorTitle')}
          description={t('claimsImports.states.errorDescription')}
          onRetry={() => {
            void claims.refetch()
          }}
        />
      ) : (
        <div
          className={
            canImport
              ? 'grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(18rem,22.5rem)]'
              : 'grid grid-cols-1 gap-4'
          }
        >
          <ClaimsImportsPageClaimsCard
            tab={tab}
            onTabChange={(next) => {
              setTab(next)
              setSelectedId(null)
            }}
            tabCounts={counts.data}
            rows={rows}
            selectedId={effectiveSelectedId}
            onSelect={setSelectedId}
            isLoading={claims.isPending}
            onReview={setViewId}
          />

          {canImport ? (
            <aside className="flex min-w-0 flex-col gap-4">
              <ClaimsImportsImportDataCard
                allowedKinds={allowedKinds}
                events={importEvents.data}
                eventsLoading={importEvents.isPending && canPickEvent}
                canPickEvent={canPickEvent}
                busy={runImport.isPending}
                onImport={(input) => runImport.mutate(input)}
                onTemplate={(kind) => {
                  void downloadTemplate(kind)
                }}
              />
              <ClaimsImportsRecentImportsCard
                rows={importsList.data ?? []}
                isLoading={importsList.isPending}
                onOpen={(job) => setOpenJobId(job.id)}
              />
            </aside>
          ) : null}
        </div>
      )}

      <ClaimsImportsPreviewDialog
        job={openJobId ? (openJob.data ?? null) : null}
        onOpenChange={(open) => {
          if (!open) setOpenJobId(null)
        }}
        confirming={confirm.isPending}
        onConfirm={() => {
          if (openJobId) confirm.mutate(openJobId)
        }}
      />

      <ClaimsImportsClaimDetailDialog
        claim={viewing}
        onOpenChange={(open) => {
          if (!open) setViewId(null)
        }}
        pending={decide.isPending}
        onApprove={
          canDecide && viewing
            ? () => decide.mutate({ id: viewing.id })
            : undefined
        }
        onReject={
          canDecide && viewing
            ? (message) => decide.mutate({ id: viewing.id, message })
            : undefined
        }
      />
    </div>
  )
}
