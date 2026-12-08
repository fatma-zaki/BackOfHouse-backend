import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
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
  type AdjustmentReason,
} from '@/features/users/api/get-user-detail'
import { errorMessage } from '@/features/users/lib/action-errors'
import { usersKeys } from '@/features/users/query-keys'

const ADJUSTMENT_REASONS: readonly AdjustmentReason[] = [
  'ATTENDANCE_NOT_RECORDED',
  'VOLUNTEER_SHIFT_MISSING',
  'GOODWILL',
  'CORRECTION',
  'OTHER',
]

/** Manual points adjustment for one member (`POST /points/adjustments`). */
export function AdjustPointsDialog({
  open,
  onOpenChange,
  userId,
  userName,
  addOnly,
  onDone,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  userId: string
  userName: string
  /** Support may only add points (points-adjustment policy). */
  addOnly: boolean
  /** After a successful adjustment, e.g. to refresh another list. */
  onDone?: () => void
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
      onDone?.()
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
