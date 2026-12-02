import { useTranslation } from 'react-i18next'
import { Card, CardContent } from '@/components/ui/card'
import type { UserDetailStats } from '@/features/users/types/users.types'

type UserDetailKpiGridProps = {
  stats: UserDetailStats
}

export function UserDetailKpiGrid({ stats }: UserDetailKpiGridProps) {
  const { t, i18n } = useTranslation()
  const kpis = [
    { id: 'pointsBalance', value: stats.points },
    { id: 'applications', value: stats.applications },
    { id: 'eventsAttended', value: stats.eventsAttended },
    { id: 'reportsAgainst', value: stats.reportsAgainst },
  ]

  return (
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {kpis.map((kpi) => (
        <Card key={kpi.id} className="shadow-sm">
          <CardContent className="px-4 py-3">
            <p className="text-[11px] font-bold text-muted-foreground">
              {t(`users.detail.kpis.${kpi.id}`)}
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-foreground">
              {kpi.value.toLocaleString(i18n.resolvedLanguage)}
            </p>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
