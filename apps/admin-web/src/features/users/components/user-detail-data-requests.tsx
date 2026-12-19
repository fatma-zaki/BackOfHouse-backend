import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, UserX } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { StatusBadge, type StatusBadgeStatus } from '@/components/shared/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  createDataRequest,
  getDataRequests,
  type DataRequest,
  type DataRequestType,
} from '@/features/users/api/data-requests'
import { usersKeys } from '@/features/users/query-keys'
import { apiErrorCode } from '@/lib/api-client'

const STATUS: Record<DataRequest['status'], StatusBadgeStatus> = {
  QUEUED: 'info',
  PROCESSING: 'info',
  DONE: 'success',
  FAILED: 'destructive',
}

/**
 * PDPL requests on the member's behalf (Super admin, `users.data_requests`): send them a
 * copy of their data, or delete their account. Both are answered within minutes.
 */
export function UserDetailDataRequests({ userId }: { userId: string }) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState<DataRequestType | null>(null)
  const requests = useQuery({
    queryKey: usersKeys.dataRequests(userId),
    queryFn: () => getDataRequests(userId),
    refetchInterval: (query) =>
      query.state.data?.some((r) => r.status === 'QUEUED' || r.status === 'PROCESSING') ? 5_000 : false,
  })

  // An erased account takes no further requests.
  const deleted = (requests.data ?? []).some((r) => r.type === 'DELETE' && r.status === 'DONE')

  const create = useMutation({
    mutationFn: (type: DataRequestType) => createDataRequest(userId, type),
    onSuccess: (_data, type) => {
      toast.success(t(`users.dataRequests.toasts.${type}`))
      setConfirming(null)
      void queryClient.invalidateQueries({ queryKey: usersKeys.detail(userId) })
    },
    onError: (error) => {
      const code = apiErrorCode(error)
      toast.error(
        code === 'CONFLICT'
          ? t('users.dataRequests.errors.open')
          : code === 'INVALID_TRANSITION'
            ? t('users.dataRequests.errors.deleted')
            : t('users.dataRequests.errors.generic'),
      )
      setConfirming(null)
    },
  })

  const when = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })

  return (
    <Card className="min-w-0 shadow-sm">
      <CardHeader>
        <CardTitle className="text-[15px] font-bold">{t('users.dataRequests.title')}</CardTitle>
        <p className="text-xs leading-relaxed text-muted-foreground">{t('users.dataRequests.description')}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            variant="outline"
            className="justify-start"
            disabled={deleted || create.isPending}
            onClick={() => setConfirming('DOWNLOAD')}
          >
            <Download aria-hidden="true" />
            {t('users.dataRequests.actions.DOWNLOAD')}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="justify-start text-destructive hover:text-destructive"
            disabled={deleted || create.isPending}
            onClick={() => setConfirming('DELETE')}
          >
            <UserX aria-hidden="true" />
            {t('users.dataRequests.actions.DELETE')}
          </Button>
        </div>

        {(requests.data ?? []).length > 0 ? (
          <ul className="flex flex-col gap-2 border-t border-border pt-3">
            {(requests.data ?? []).map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-foreground">{t(`users.dataRequests.types.${r.type}`)}</p>
                  <p className="text-muted-foreground">
                    {t(`users.dataRequests.by.${r.requested_by}`)} · {when(r.created_at)}
                  </p>
                </div>
                <StatusBadge status={STATUS[r.status]} className="shrink-0">
                  {t(`users.dataRequests.statuses.${r.status}`)}
                </StatusBadge>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>

      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null)
        }}
        title={confirming ? t(`users.dataRequests.confirm.${confirming}.title`) : ''}
        description={confirming ? t(`users.dataRequests.confirm.${confirming}.description`) : ''}
        confirmLabel={confirming ? t(`users.dataRequests.confirm.${confirming}.action`) : ''}
        destructive={confirming === 'DELETE'}
        isLoading={create.isPending}
        onConfirm={() => {
          if (confirming) create.mutate(confirming)
        }}
      />
    </Card>
  )
}
