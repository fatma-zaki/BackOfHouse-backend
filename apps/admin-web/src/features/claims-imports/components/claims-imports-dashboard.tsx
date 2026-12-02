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
import { ClaimsImportsClaimDetailDialog } from '@/features/claims-imports/components/claims-imports-claim-detail-dialog'
import { ClaimsImportsHeader } from '@/features/claims-imports/components/claims-imports-header'
import { ClaimsImportsImportDataCard } from '@/features/claims-imports/components/claims-imports-import-data-card'
import { ClaimsImportsPageClaimsCard } from '@/features/claims-imports/components/claims-imports-page-claims-card'
import { ClaimsImportsRecentImportsCard } from '@/features/claims-imports/components/claims-imports-recent-imports-card'
import {
  useClaimCounts,
  useClaims,
} from '@/features/claims-imports/hooks/use-claims-imports-dashboard'
import { IMPORTS_DEMO } from '@/features/claims-imports/mocks/claims-imports.mock'
import { claimsImportsKeys } from '@/features/claims-imports/query-keys'
import type { ClaimsTabId } from '@/features/claims-imports/types/claims-imports.types'
import { apiErrorCode } from '@/lib/api-client'

export function ClaimsImportsDashboard() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const canDecide = useSession().hasPermission('claims.decide')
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
        <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(18rem,22.5rem)]">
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

          {/* Imports have no API yet (Phase 7): demo data. */}
          <aside className="flex min-w-0 flex-col gap-4">
            <p
              role="note"
              className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs font-medium text-foreground"
            >
              {t('claimsImports.importsDemoNote')}
            </p>
            <ClaimsImportsImportDataCard />
            <ClaimsImportsRecentImportsCard rows={IMPORTS_DEMO.recentImports} />
          </aside>
        </div>
      )}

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
