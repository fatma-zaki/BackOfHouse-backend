import { BadgeCheck, Lock } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Card, CardContent } from '@/components/ui/card'
import { UsersTypeBadge } from '@/features/users/components/users-type-badge'
import type {
  UserAvatarTone,
  UserDetailProfile,
} from '@/features/users/types/users.types'
import { useDateFormat } from '@/lib/format'
import { cn } from '@/lib/utils'

const avatarToneClassNames: Record<UserAvatarTone, string> = {
  violet: 'bg-primary/15 text-primary',
  sky: 'bg-info/15 text-info',
  mint: 'bg-success/15 text-success',
  amber: 'bg-warning/15 text-warning',
  rose: 'bg-destructive/10 text-destructive',
  slate: 'bg-muted text-muted-foreground',
}

type UserDetailProfileCardProps = {
  profile: UserDetailProfile
}

export function UserDetailProfileCard({ profile }: UserDetailProfileCardProps) {
  const { t } = useTranslation()
  const format = useDateFormat()
  const [now] = useState(() => Date.now())
  // Email and phone come back null for roles without users.contact.view.
  const hidden = t('users.detail.hiddenForRole')

  const detailRows: { labelKey: string; value: string; ltr?: boolean }[] = [
    {
      labelKey: 'email',
      value: profile.email ?? hidden,
      ltr: Boolean(profile.email),
    },
    {
      labelKey: 'phone',
      value: profile.phone ?? hidden,
      ltr: Boolean(profile.phone),
    },
    ...(profile.university
      ? [{ labelKey: 'university', value: profile.university }]
      : []),
    ...(profile.verifiedAt
      ? [
          {
            labelKey: 'verified',
            value: profile.verifiedBy
              ? t('users.detail.verifiedOnBy', {
                  date: format.fullDate(profile.verifiedAt),
                  name: profile.verifiedBy,
                })
              : format.fullDate(profile.verifiedAt),
          },
        ]
      : []),
    {
      labelKey: 'lastActive',
      value: profile.lastActiveAt
        ? format.relative(profile.lastActiveAt, now)
        : '—',
    },
  ]

  return (
    <Card className="shadow-sm">
      <CardContent className="flex flex-col gap-4 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              'inline-flex size-14 shrink-0 items-center justify-center rounded-full text-base font-bold',
              avatarToneClassNames[profile.avatarTone],
            )}
            aria-hidden="true"
          >
            {profile.initials}
          </span>
          <div className="min-w-0 space-y-1.5">
            <p className="flex flex-wrap items-center gap-1.5 text-lg font-bold text-foreground">
              {profile.name}
              {profile.verified ? (
                <BadgeCheck
                  className="size-4 text-primary"
                  aria-label={t('users.verification.verified')}
                />
              ) : null}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <UsersTypeBadge typeId={profile.typeId}>
                {t(`users.types.${profile.typeId}`)}
              </UsersTypeBadge>
            </div>
          </div>
        </div>

        <dl className="space-y-2.5 text-sm">
          {detailRows.map((row) => (
            <div
              key={row.labelKey}
              className="grid grid-cols-[6.5rem_1fr] gap-2"
            >
              <dt className="font-bold text-muted-foreground">
                {t(`users.detail.fields.${row.labelKey}`)}
              </dt>
              <dd
                className="min-w-0 break-words font-medium text-foreground"
                dir={row.ltr ? 'ltr' : undefined}
              >
                {row.value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="flex gap-2 rounded-lg bg-muted/60 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <p>{t('users.detail.privacyNote', { name: profile.name })}</p>
        </div>
      </CardContent>
    </Card>
  )
}
