import { useTranslation } from 'react-i18next'
import { Card, CardContent } from '@/components/ui/card'
import type { PointsTransaction } from '@/features/users/api/get-user-detail'
import { UsersPointsSourceBadge } from '@/features/users/components/users-points-source-badge'
import type { UserPointsSourceTone } from '@/features/users/types/users.types'
import { useDateFormat } from '@/lib/format'
import { cn } from '@/lib/utils'

const GRID =
  'grid grid-cols-[minmax(5rem,0.7fr)_minmax(0,1.5fr)_minmax(6rem,0.9fr)_minmax(4rem,0.5fr)] items-center gap-2'

const SOURCE_TONE: Record<PointsTransaction['type'], UserPointsSourceTone> = {
  EVENT_ATTENDANCE: 'success',
  WORKSHOP_ATTENDANCE: 'success',
  VOLUNTEER_SHIFT: 'info',
  PROFILE_COMPLETED: 'violet',
  REFERRAL: 'violet',
  REWARD_REDEMPTION: 'warning',
  MANUAL_ADJUSTMENT: 'neutral',
  REVERSAL: 'neutral',
}

type UserDetailPointsTableProps = {
  entries: readonly PointsTransaction[]
}

/** The member's points history (`GET /users/{id}/points`). */
export function UserDetailPointsTable({ entries }: UserDetailPointsTableProps) {
  const { t, i18n } = useTranslation()
  const format = useDateFormat()

  return (
    <Card className="gap-0 overflow-hidden py-0 shadow-sm">
      <CardContent className="px-0 py-0">
        <div className="overflow-x-auto" role="table">
          <div
            role="row"
            className={cn(
              GRID,
              'border-b border-border bg-muted/40 px-4 py-2.5',
            )}
          >
            {(['date', 'activity', 'source', 'points'] as const).map((col) => (
              <div
                key={col}
                role="columnheader"
                className="text-[11px] font-bold text-muted-foreground last:text-end"
              >
                {t(`users.detail.pointsColumns.${col}`)}
              </div>
            ))}
          </div>

          <div role="rowgroup">
            {entries.map((entry) => (
              <div
                key={entry.id}
                role="row"
                className={cn(
                  GRID,
                  'border-b border-border px-4 py-3 last:border-b-0',
                )}
              >
                <div role="cell" className="text-[13px] text-muted-foreground">
                  {format.shortDate(entry.created_at)}
                </div>
                <div role="cell" className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-foreground">
                    {entry.title ?? t(`users.detail.pointTypes.${entry.type}`)}
                  </p>
                  {entry.reason || entry.subtitle ? (
                    <p className="truncate text-xs text-muted-foreground">
                      {entry.reason
                        ? t(
                            `users.dialogs.adjustPoints.reasons.${entry.reason}`,
                            {
                              defaultValue: entry.reason,
                            },
                          )
                        : entry.subtitle}
                    </p>
                  ) : null}
                </div>
                <div role="cell">
                  <UsersPointsSourceBadge tone={SOURCE_TONE[entry.type]}>
                    {entry.type === 'MANUAL_ADJUSTMENT' &&
                    entry.created_by?.name
                      ? t('users.detail.manualBy', {
                          name: entry.created_by.name,
                        })
                      : t(`users.detail.pointTypes.${entry.type}`)}
                  </UsersPointsSourceBadge>
                </div>
                <div
                  role="cell"
                  className={cn(
                    'text-end text-[13px] font-bold tabular-nums',
                    entry.amount >= 0 ? 'text-success' : 'text-destructive',
                  )}
                >
                  {entry.amount >= 0 ? '+' : ''}
                  {entry.amount.toLocaleString(i18n.resolvedLanguage)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
