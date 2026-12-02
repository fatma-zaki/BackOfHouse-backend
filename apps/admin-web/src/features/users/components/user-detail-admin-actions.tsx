import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AxiosError } from 'axios'
import {
  Ban,
  ChevronRight,
  KeyRound,
  Pencil,
  RotateCcw,
  ShieldOff,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useSession } from '@/app/providers/session'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  adjustPoints,
  removeVerification,
  sendPasswordReset,
  suspendUser,
  unsuspendUser,
  type AdjustmentReason,
} from '@/features/users/api/get-user-detail'
import { usersKeys } from '@/features/users/query-keys'
import type { UserDetailData } from '@/features/users/types/users.types'
import { apiErrorCode, type ApiError } from '@/lib/api-client'
import { cn } from '@/lib/utils'

type ActionId =
  | 'adjustPoints'
  | 'resetPassword'
  | 'removeVerification'
  | 'suspendAccount'
  | 'unsuspendAccount'

const ICONS: Record<ActionId, typeof Pencil> = {
  adjustPoints: Pencil,
  resetPassword: KeyRound,
  removeVerification: ShieldOff,
  suspendAccount: Ban,
  unsuspendAccount: RotateCcw,
}

const ADJUSTMENT_REASONS: readonly AdjustmentReason[] = [
  'ATTENDANCE_NOT_RECORDED',
  'VOLUNTEER_SHIFT_MISSING',
  'GOODWILL',
  'CORRECTION',
  'OTHER',
]

/** The first field error from a 422, if any. */
function fieldError(error: unknown): string | undefined {
  if (!(error instanceof AxiosError)) return undefined
  const body = error.response?.data as Partial<ApiError> | undefined
  const first = body?.errors ? Object.values(body.errors)[0] : undefined
  return first?.[0]
}

function errorMessage(
  t: (key: string, options?: Record<string, unknown>) => string,
  error: unknown,
): string {
  switch (apiErrorCode(error)) {
    case 'MONTHLY_CAP_REACHED':
      return t('users.errors.monthlyCap')
    case 'FORBIDDEN':
      return t('users.errors.forbidden')
    case 'VALIDATION_FAILED': {
      const detail = fieldError(error)
      return detail
        ? t('users.errors.invalidWith', { detail })
        : t('users.errors.invalid')
    }
    default:
      return t('users.errors.generic')
  }
}

/** A required reason, for suspending and removing verification. */
function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  pending,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmLabel: string
  pending: boolean
  onConfirm: (reason: string) => void
}) {
  const { t } = useTranslation()
  const [reason, setReason] = useState('')
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setReason('')
        onOpenChange(next)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (reason.trim()) onConfirm(reason.trim())
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="action-reason">{t('users.dialogs.reason')}</Label>
            <Textarea
              id="action-reason"
              value={reason}
              maxLength={2000}
              rows={3}
              onChange={(event) => setReason(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t('users.dialogs.reasonHint')}
            </p>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {t('actions.cancel')}
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={!reason.trim() || pending}
            >
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function AdjustPointsDialog({
  open,
  onOpenChange,
  userId,
  userName,
  addOnly,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  userId: string
  userName: string
  /** Support may only add points (points-adjustment policy). */
  addOnly: boolean
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState<AdjustmentReason>(
    'ATTENDANCE_NOT_RECORDED',
  )
  const [note, setNote] = useState('')
  // One key per opened dialog: a retried submit never adjusts twice.
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID(),
  )

  const value = Number(amount)
  const amountValid =
    amount !== '' &&
    Number.isInteger(value) &&
    value !== 0 &&
    Math.abs(value) <= 100_000 &&
    (!addOnly || value > 0)
  const noteValid = note.trim().length >= 5

  const reset = () => {
    setAmount('')
    setReason('ATTENDANCE_NOT_RECORDED')
    setNote('')
    setIdempotencyKey(crypto.randomUUID())
  }

  const save = useMutation({
    mutationFn: () =>
      adjustPoints(
        { user_id: userId, amount: value, reason, note: note.trim() },
        idempotencyKey,
      ),
    onSuccess: async () => {
      toast.success(t('users.toasts.pointsAdjusted', { name: userName }))
      reset()
      onOpenChange(false)
      await queryClient.invalidateQueries({
        queryKey: usersKeys.detail(userId),
      })
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset()
        onOpenChange(next)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (amountValid && noteValid) save.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {t('users.dialogs.adjustPoints.title', { name: userName })}
            </DialogTitle>
            <DialogDescription>
              {addOnly
                ? t('users.dialogs.adjustPoints.supportHint')
                : t('users.dialogs.adjustPoints.description')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="adjust-amount">
              {t('users.dialogs.adjustPoints.amount')}
            </Label>
            <Input
              id="adjust-amount"
              inputMode="numeric"
              dir="ltr"
              value={amount}
              placeholder={addOnly ? '50' : '50 / -50'}
              onChange={(event) =>
                setAmount(event.target.value.replace(/[^\d-]/g, ''))
              }
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adjust-reason">
              {t('users.dialogs.adjustPoints.reason')}
            </Label>
            <Select
              value={reason}
              onValueChange={(next) => setReason(next as AdjustmentReason)}
            >
              <SelectTrigger id="adjust-reason" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ADJUSTMENT_REASONS.map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(`users.dialogs.adjustPoints.reasons.${value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adjust-note">
              {t('users.dialogs.adjustPoints.note')}
            </Label>
            <Textarea
              id="adjust-note"
              rows={3}
              maxLength={1000}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t('users.dialogs.adjustPoints.noteHint')}
            </p>
          </div>

          {save.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(t, save.error)}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {t('actions.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={!amountValid || !noteValid || save.isPending}
            >
              {t('users.adminActions.adjustPoints')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

type UserDetailAdminActionsProps = {
  user: UserDetailData
}

/** Actions the API allows the signed-in staff member on this member. */
export function UserDetailAdminActions({ user }: UserDetailAdminActionsProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { hasPermission, role } = useSession()
  const { id: userId, name } = user.profile
  const [open, setOpen] = useState<ActionId | null>(null)

  const allowed = new Set(user.allowedActions)
  const actions: ActionId[] = [
    ...(hasPermission('points.adjust') ? (['adjustPoints'] as const) : []),
    ...(allowed.has('RESET_PASSWORD') ? (['resetPassword'] as const) : []),
    ...(allowed.has('REMOVE_VERIFICATION')
      ? (['removeVerification'] as const)
      : []),
    ...(allowed.has('SUSPEND') ? (['suspendAccount'] as const) : []),
    ...(allowed.has('UNSUSPEND') ? (['unsuspendAccount'] as const) : []),
  ]

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: usersKeys.all })

  const run = useMutation({
    mutationFn: async ({ id, reason }: { id: ActionId; reason?: string }) => {
      switch (id) {
        case 'resetPassword':
          return sendPasswordReset(userId)
        case 'suspendAccount':
          return suspendUser(userId, reason ?? '')
        case 'unsuspendAccount':
          return unsuspendUser(userId)
        case 'removeVerification':
          return removeVerification(userId, reason ?? '')
      }
    },
    onSuccess: async (_data, { id }) => {
      toast.success(t(`users.toasts.done.${id}`, { name }))
      setOpen(null)
      await refresh()
    },
    onError: (error) => toast.error(errorMessage(t, error)),
  })

  if (actions.length === 0) return null

  return (
    <>
      <Card className="shadow-sm">
        <CardHeader className="px-4 pt-4 pb-2 sm:px-5">
          <CardTitle className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
            {t('users.detail.adminActionsTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-2 pb-2 sm:px-3">
          <ul className="flex flex-col">
            {actions.map((id) => {
              const Icon = ICONS[id]
              const destructive =
                id === 'suspendAccount' || id === 'removeVerification'
              return (
                <li key={id}>
                  <button
                    type="button"
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-start text-sm font-bold transition-colors hover:bg-muted/70',
                      destructive
                        ? 'text-destructive hover:bg-destructive/5'
                        : 'text-foreground',
                    )}
                    onClick={() => setOpen(id)}
                  >
                    <Icon
                      className="size-4 shrink-0 opacity-80"
                      aria-hidden="true"
                    />
                    <span className="flex-1">
                      {t(`users.adminActions.${id}`)}
                    </span>
                    <ChevronRight
                      className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              )
            })}
          </ul>
        </CardContent>
      </Card>

      <AdjustPointsDialog
        open={open === 'adjustPoints'}
        onOpenChange={(next) => setOpen(next ? 'adjustPoints' : null)}
        userId={userId}
        userName={name}
        addOnly={role === 'support'}
      />

      <ConfirmDialog
        open={open === 'resetPassword'}
        onOpenChange={(next) => setOpen(next ? 'resetPassword' : null)}
        title={t('users.dialogs.resetPassword.title', { name })}
        description={t('users.dialogs.resetPassword.description')}
        confirmLabel={t('users.dialogs.resetPassword.confirm')}
        isLoading={run.isPending}
        onConfirm={() => run.mutate({ id: 'resetPassword' })}
      />

      <ConfirmDialog
        open={open === 'unsuspendAccount'}
        onOpenChange={(next) => setOpen(next ? 'unsuspendAccount' : null)}
        title={t('users.dialogs.unsuspend.title', { name })}
        description={t('users.dialogs.unsuspend.description')}
        confirmLabel={t('users.adminActions.unsuspendAccount')}
        isLoading={run.isPending}
        onConfirm={() => run.mutate({ id: 'unsuspendAccount' })}
      />

      <ReasonDialog
        open={open === 'suspendAccount'}
        onOpenChange={(next) => setOpen(next ? 'suspendAccount' : null)}
        title={t('users.dialogs.suspend.title', { name })}
        description={t('users.dialogs.suspend.description')}
        confirmLabel={t('users.adminActions.suspendAccount')}
        pending={run.isPending}
        onConfirm={(reason) => run.mutate({ id: 'suspendAccount', reason })}
      />

      <ReasonDialog
        open={open === 'removeVerification'}
        onOpenChange={(next) => setOpen(next ? 'removeVerification' : null)}
        title={t('users.dialogs.removeVerification.title', { name })}
        description={t('users.dialogs.removeVerification.description')}
        confirmLabel={t('users.adminActions.removeVerification')}
        pending={run.isPending}
        onConfirm={(reason) => run.mutate({ id: 'removeVerification', reason })}
      />
    </>
  )
}
