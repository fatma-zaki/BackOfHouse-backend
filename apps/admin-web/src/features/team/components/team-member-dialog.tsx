import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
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
import { API_ROLE } from '@/features/auth/lib/roles'
import {
  cancelInvite,
  inviteTeammate,
  updateTeammate,
} from '@/features/team/api/team-mutations'
import { teamKeys } from '@/features/team/query-keys'
import {
  API_STAFF_ROLES,
  type ApiStaffRole,
  type TeamAdminRow,
} from '@/features/team/types/team.types'
import { apiErrorCode } from '@/lib/api-client'

type TeamMemberDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Omit to invite someone new. */
  member?: TeamAdminRow
}

/** i18n key for a failed team change, from the API error code. */
function errorKey(error: unknown): string {
  switch (apiErrorCode(error)) {
    case 'STAFF_ALREADY_EXISTS':
      return 'team.errors.alreadyExists'
    case 'EMAIL_DOMAIN_NOT_ALLOWED':
      return 'team.errors.emailDomain'
    case 'LAST_SUPER_ADMIN':
      return 'team.errors.lastSuperAdmin'
    case 'FORBIDDEN':
      return 'team.errors.forbidden'
    case 'VALIDATION_FAILED':
      return 'team.errors.invalid'
    default:
      return 'team.errors.generic'
  }
}

function RoleSelect({
  id,
  value,
  onChange,
}: {
  id: string
  value: ApiStaffRole
  onChange: (role: ApiStaffRole) => void
}) {
  const { t } = useTranslation()
  return (
    <Select
      value={value}
      onValueChange={(next) => onChange(next as ApiStaffRole)}
    >
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {API_STAFF_ROLES.map((role) => (
          <SelectItem key={role} value={role}>
            {t(`team.roles.${API_ROLE[role]}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** Invite a teammate, or change a teammate's role and access (`team.manage`). */
export function TeamMemberDialog({
  open,
  onOpenChange,
  member,
}: TeamMemberDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {/* Remount per member so the form starts from their current values. */}
        {member ? (
          <EditForm
            key={member.id}
            member={member}
            onDone={() => onOpenChange(false)}
          />
        ) : (
          <InviteForm onDone={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function InviteForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(1, { message: t('team.invite.errors.nameRequired') })
      .max(120),
    email: z
      .string()
      .trim()
      .email({ message: t('team.invite.errors.emailInvalid') })
      .max(254),
    role: z.enum(API_STAFF_ROLES),
  })
  type Values = z.infer<typeof schema>

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', role: 'REVIEWER' },
  })

  const invite = useMutation({
    mutationFn: inviteTeammate,
    onSuccess: async (user) => {
      await queryClient.invalidateQueries({ queryKey: teamKeys.all })
      toast.success(t('team.invite.sent', { name: user.name }))
      onDone()
    },
  })

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={handleSubmit((values) => invite.mutate(values))}
    >
      <DialogHeader>
        <DialogTitle>{t('team.invite.title')}</DialogTitle>
        <DialogDescription>{t('team.invite.description')}</DialogDescription>
      </DialogHeader>

      <div className="space-y-1.5">
        <Label htmlFor="invite-name">{t('team.invite.fields.name')}</Label>
        <Input id="invite-name" autoComplete="off" {...register('name')} />
        {errors.name ? (
          <p role="alert" className="text-sm text-destructive">
            {errors.name.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="invite-email">{t('team.invite.fields.email')}</Label>
        <Input
          id="invite-email"
          type="email"
          dir="ltr"
          autoComplete="off"
          {...register('email')}
        />
        {errors.email ? (
          <p role="alert" className="text-sm text-destructive">
            {errors.email.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="invite-role">{t('team.admins.columns.role')}</Label>
        <Controller
          name="role"
          control={control}
          render={({ field }) => (
            <RoleSelect
              id="invite-role"
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
      </div>

      {invite.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {t(errorKey(invite.error))}
        </p>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {t('actions.cancel')}
        </Button>
        <Button type="submit" disabled={invite.isPending}>
          {invite.isPending
            ? t('team.invite.sending')
            : t('team.invite.submit')}
        </Button>
      </DialogFooter>
    </form>
  )
}

function EditForm({
  member,
  onDone,
}: {
  member: TeamAdminRow
  onDone: () => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const invited = member.status === 'INVITED'

  const { control, handleSubmit, formState } = useForm<{ role: ApiStaffRole }>({
    defaultValues: { role: member.apiRole },
  })

  const done = async (messageKey: string) => {
    await queryClient.invalidateQueries({ queryKey: teamKeys.all })
    toast.success(t(messageKey, { name: member.name }))
    onDone()
  }

  const update = useMutation({
    mutationFn: (body: Parameters<typeof updateTeammate>[1]) =>
      updateTeammate(member.id, body),
  })
  const revoke = useMutation({ mutationFn: () => cancelInvite(member.id) })
  const error = update.error ?? revoke.error
  const busy = update.isPending || revoke.isPending

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={handleSubmit(({ role }) =>
        update.mutate({ role }, { onSuccess: () => done('team.edit.saved') }),
      )}
    >
      <DialogHeader>
        <DialogTitle>{t('team.edit.title', { name: member.name })}</DialogTitle>
        <DialogDescription dir="ltr" className="text-start">
          {member.email}
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-1.5">
        <Label htmlFor="edit-role">{t('team.admins.columns.role')}</Label>
        <Controller
          name="role"
          control={control}
          render={({ field }) => (
            <RoleSelect
              id="edit-role"
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
        {!invited ? (
          <p className="text-xs text-muted-foreground">
            {t('team.edit.roleNote')}
          </p>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {t(errorKey(error))}
        </p>
      ) : null}

      <DialogFooter className="gap-2 sm:justify-between">
        {invited ? (
          <Button
            type="button"
            variant="outline"
            className="text-destructive"
            disabled={busy}
            onClick={() =>
              revoke.mutate(undefined, {
                onSuccess: () => done('team.edit.inviteCancelled'),
              })
            }
          >
            {t('team.edit.cancelInvite')}
          </Button>
        ) : member.status === 'ACTIVE' ? (
          <Button
            type="button"
            variant="outline"
            className="text-destructive"
            disabled={busy}
            onClick={() =>
              update.mutate(
                { status: 'DISABLED' },
                { onSuccess: () => done('team.edit.disabled') },
              )
            }
          >
            {t('team.edit.disable')}
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() =>
              update.mutate(
                { status: 'ACTIVE' },
                { onSuccess: () => done('team.edit.enabled') },
              )
            }
          >
            {t('team.edit.enable')}
          </Button>
        )}
        <Button type="submit" disabled={busy || !formState.isDirty}>
          {update.isPending ? t('team.edit.saving') : t('actions.save')}
        </Button>
      </DialogFooter>
    </form>
  )
}
