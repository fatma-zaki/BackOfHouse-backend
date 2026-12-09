import { StatCard } from '@/components/shared/stat-card'
import type { MyWorkKpi } from '@/features/my-work/types/my-work.types'
import { cn } from '@/lib/utils'

type MyWorkKpiGridProps = {
  kpis: readonly MyWorkKpi[] | undefined
  isLoading?: boolean
}

export function MyWorkKpiGrid({ kpis, isLoading = false }: MyWorkKpiGridProps) {
  const rows: readonly MyWorkKpi[] =
    kpis ?? Array.from({ length: 4 }, (_, index) => ({ id: `skeleton-${index}`, label: '', value: '' }))

  return (
    <div className={cn('grid grid-cols-2 gap-3', rows.length === 5 ? 'xl:grid-cols-5' : 'xl:grid-cols-4')}>
      {rows.map((kpi) => (
        <StatCard
          key={kpi.id}
          title={isLoading ? '…' : kpi.label}
          value={isLoading ? '—' : kpi.value}
          description={!isLoading ? kpi.description : undefined}
          isLoading={isLoading}
        />
      ))}
    </div>
  )
}
