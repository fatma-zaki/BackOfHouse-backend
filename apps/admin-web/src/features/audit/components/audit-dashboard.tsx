import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from '@/app/providers/session'
import { ErrorState } from '@/components/shared/error-state'
import { auditDefaultRange } from '@/features/audit/constants'
import { AuditHeader } from '@/features/audit/components/audit-header'
import { AuditTable } from '@/features/audit/components/audit-table'
import { AuditToolbar } from '@/features/audit/components/audit-toolbar'
import {
  useAuditActors,
  useAuditLog,
} from '@/features/audit/hooks/use-audit-dashboard'
import {
  AUDIT_ACTION_FAMILIES,
  AUDIT_CATEGORY,
  type AuditFilters,
  type AuditTabId,
} from '@/features/audit/types/audit.types'

const PAGE_SIZE = 20

export function AuditDashboard() {
  const { t } = useTranslation()
  const { hasPermission } = useSession()
  const [tab, setTab] = useState<AuditTabId>('all')
  const [filters, setFilters] = useState<AuditFilters>(() => ({
    ...auditDefaultRange(),
    actorId: 'all',
    action: 'all',
    page: 1,
    pageSize: PAGE_SIZE,
  }))

  const log = useAuditLog({
    ...filters,
    category: tab === 'all' ? undefined : AUDIT_CATEGORY[tab],
  })
  const actors = useAuditActors(hasPermission('team.view'))

  const update = (patch: Partial<AuditFilters>) =>
    setFilters((current) => ({ ...current, ...patch, page: 1 }))

  const actorOptions = [
    { value: 'all', label: t('audit.filters.admin') },
    ...(actors.data ?? []).map((a) => ({ value: a.id, label: a.name })),
  ]
  const actionOptions = [
    { value: 'all', label: t('audit.filters.action') },
    ...AUDIT_ACTION_FAMILIES.map((family) => ({
      value: family,
      label: t(`audit.families.${family}`),
    })),
  ]

  return (
    <div className="flex flex-col gap-4">
      <AuditHeader
        range={{ from: filters.from, to: filters.to }}
        onRangeChange={(next) => update({ from: next.from, to: next.to })}
      />

      {!log.isPending && log.isError ? (
        <ErrorState
          title={t('audit.states.errorTitle')}
          description={t('audit.states.errorDescription')}
          onRetry={() => {
            void log.refetch()
          }}
        />
      ) : (
        <>
          <AuditToolbar
            tab={tab}
            onTabChange={(next) => {
              setTab(next)
              update({})
            }}
            actorId={filters.actorId}
            onActorChange={(actorId) => update({ actorId })}
            actorOptions={actorOptions}
            action={filters.action}
            onActionChange={(action) => update({ action })}
            actionOptions={actionOptions}
          />

          <AuditTable
            entries={log.data?.entries ?? []}
            isLoading={log.isPending}
            isRefreshing={log.isFetching && !log.isPending}
            page={filters.page}
            pageSize={filters.pageSize}
            totalItems={log.data?.total ?? 0}
            onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
          />
        </>
      )}
    </div>
  )
}
