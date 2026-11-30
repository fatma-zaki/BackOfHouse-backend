import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AxiosError } from 'axios'
import { useForm } from 'react-hook-form'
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
import { changePassword } from '@/features/auth/api/auth.api'
import { authQueryKeys } from '@/features/auth/query-keys'
import {
  createPasswordChangeSchema,
  type PasswordChangeValues,
} from '@/features/auth/schemas/password.schema'
import type { ApiError } from '@/lib/api-client'

type PasswordDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** From `GET /me`: whether a password is already set (then the current one is required). */
  hasPassword: boolean
}

type FieldName = keyof PasswordChangeValues

/** API field names (contracts/admin `StaffPasswordChange`) → form fields. */
const API_FIELDS: Record<string, FieldName> = {
  current_password: 'currentPassword',
  new_password: 'newPassword',
}

/** Sets or changes the signed-in staff member's password (`PUT /me/password`). */
export function PasswordDialog({
  open,
  onOpenChange,
  hasPassword,
}: PasswordDialogProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<PasswordChangeValues>({
    resolver: zodResolver(createPasswordChangeSchema(t, hasPassword)),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  })

  const save = useMutation({
    mutationFn: changePassword,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: authQueryKeys.me })
      toast.success(t(hasPassword ? 'password.changed' : 'password.set'))
      reset()
      onOpenChange(false)
    },
    onError: (error) => {
      const body =
        error instanceof AxiosError
          ? (error.response?.data as Partial<ApiError> | undefined)
          : undefined
      if (body?.code === 'VALIDATION_FAILED' && body.errors) {
        for (const [apiField, messages] of Object.entries(body.errors)) {
          const field = API_FIELDS[apiField]
          if (!field) continue
          const known = messages.includes('is incorrect')
            ? t('password.errors.currentIncorrect')
            : messages.includes('must not be your email')
              ? t('password.errors.notEmail')
              : messages.join(', ')
          setError(field, { message: known })
        }
        return
      }
      toast.error(
        error instanceof AxiosError && error.response?.status === 429
          ? t('login.errors.tooManyAttempts')
          : t('password.errors.generic'),
      )
    },
  })

  const onSubmit = handleSubmit((values) => {
    save.mutate({
      new_password: values.newPassword,
      ...(hasPassword ? { current_password: values.currentPassword } : {}),
    })
  })

  const field = (name: FieldName, labelKey: string, autoComplete: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`password-${name}`}>{t(labelKey)}</Label>
      <Input
        id={`password-${name}`}
        type="password"
        dir="ltr"
        autoComplete={autoComplete}
        aria-invalid={Boolean(errors[name])}
        aria-describedby={errors[name] ? `password-${name}-error` : undefined}
        {...register(name)}
      />
      {errors[name] ? (
        <p
          id={`password-${name}-error`}
          role="alert"
          className="text-sm text-destructive"
        >
          {errors[name]?.message}
        </p>
      ) : null}
    </div>
  )

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset()
        onOpenChange(next)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>
              {t(hasPassword ? 'password.changeTitle' : 'password.setTitle')}
            </DialogTitle>
            <DialogDescription>{t('password.description')}</DialogDescription>
          </DialogHeader>

          {hasPassword
            ? field(
                'currentPassword',
                'password.fields.current',
                'current-password',
              )
            : null}
          {field('newPassword', 'password.fields.new', 'new-password')}
          {field('confirmPassword', 'password.fields.confirm', 'new-password')}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {t('actions.cancel')}
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? t('password.saving') : t('actions.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
