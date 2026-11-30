import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from '@/app/providers/session'
import { ErrorState } from '@/components/shared/error-state'
import { TeamAdminsTable } from '@/features/team/components/team-admins-table'
import { TeamHeader } from '@/features/team/components/team-header'
import { TeamMemberDialog } from '@/features/team/components/team-member-dialog'
import { TeamPermissionsMatrix } from '@/features/team/components/team-permissions-matrix'
import { useTeamDashboard } from '@/features/team/hooks/use-team-dashboard'
import type { TeamAdminRow } from '@/features/team/types/team.types'

type DialogState = { open: false } | { open: true; member?: TeamAdminRow }

export function TeamDashboard() {
  const { t } = useTranslation()
  const { hasPermission } = useSession()
  const { data, isPending, isError, refetch } = useTeamDashboard()
  const [dialog, setDialog] = useState<DialogState>({ open: false })
  const canManage = hasPermission('team.manage')

  return (
    <div className="flex flex-col gap-4">
      <TeamHeader
        onInvite={canManage ? () => setDialog({ open: true }) : undefined}
      />

      {!isPending && isError ? (
        <ErrorState
          title={t('team.states.errorTitle')}
          description={t('team.states.errorDescription')}
          onRetry={() => {
            void refetch()
          }}
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          <TeamAdminsTable
            rows={data?.admins ?? []}
            isLoading={isPending}
            onEdit={
              canManage
                ? (member) => setDialog({ open: true, member })
                : undefined
            }
          />
          <TeamPermissionsMatrix
            rows={data?.permissions ?? []}
            isLoading={isPending}
          />
        </div>
      )}

      <TeamMemberDialog
        open={dialog.open}
        member={dialog.open ? dialog.member : undefined}
        onOpenChange={(open) => {
          if (!open) setDialog({ open: false })
        }}
      />
    </div>
  )
}
