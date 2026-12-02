import { ChevronLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { UserDetailProfile } from '@/features/users/types/users.types'
import { useDateFormat } from '@/lib/format'

type UserDetailHeaderProps = {
  profile: UserDetailProfile
}

export function UserDetailHeader({ profile }: UserDetailHeaderProps) {
  const { t } = useTranslation()
  const format = useDateFormat()

  const subtitleParts = [
    t(`users.types.${profile.typeId}`),
    profile.city,
    profile.joinedAt
      ? t('users.detail.memberSince', {
          date: format.monthYear(profile.joinedAt),
        })
      : null,
    profile.suspended ? t('users.table.suspended') : null,
  ].filter(Boolean)

  return (
    <div className="flex flex-col gap-3">
      <Link
        to="/admin/users"
        className="inline-flex w-fit items-center gap-1 text-sm font-bold text-primary hover:underline"
      >
        <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
        {t('users.detail.backToUsers')}
      </Link>

      <div className="min-w-0 space-y-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
          {profile.name}
        </h1>
        <p className="text-sm text-muted-foreground">
          {subtitleParts.join(' · ')}
        </p>
      </div>
    </div>
  )
}
