import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { Button } from '@/components/ui/button'
import { bulkSuspend } from '@/features/users/api/get-users-dashboard'
import { usersKeys } from '@/features/users/query-keys'
import { cn } from '@/lib/utils'

type UsersSelectionBarProps = {
  selectedIds: readonly string[]
  /** `users.bulk` and `accounts.suspend`. */
  canSuspend: boolean
  onClear: () => void
  className?: string
}

/**
 * Actions on the selected users. Bulk suspend is the only one the API carries out
 * today (`POST /users/bulk`); message, tag and export arrive with later phases.
 */
export function UsersSelectionBar({
  selectedIds,
  canSuspend,
  onClear,
  className,
}: UsersSelectionBarProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [suspendOpen, setSuspendOpen] = useState(false)
  const count = selectedIds.length

  const suspend = useMutation({
    mutationFn: () => bulkSuspend([...selectedIds]),
    onSuccess: async () => {
      toast.success(t('users.toasts.suspendQueued', { count }))
      setSuspendOpen(false)
      onClear()
      await queryClient.invalidateQueries({ queryKey: usersKeys.lists() })
    },
    onError: () => toast.error(t('users.toasts.suspendFailed')),
  })

  if (count <= 0) return null

  return (
    <>
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-2',
          className,
        )}
      >
        <p className="text-[13px] font-bold text-foreground">
          {t('users.selection.count', { count })}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {canSuspend ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-full text-xs font-bold text-destructive"
              onClick={() => setSuspendOpen(true)}
            >
              {t('users.selection.suspend')}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 rounded-full text-xs font-bold"
            onClick={onClear}
          >
            {t('users.selection.clear')}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={suspendOpen}
        onOpenChange={setSuspendOpen}
        title={t('users.toasts.suspendConfirmTitle', { count })}
        description={t('users.toasts.suspendConfirmDescription')}
        confirmLabel={t('users.selection.suspend')}
        destructive
        onConfirm={() => suspend.mutate()}
      />
    </>
  )
}
