import { useTranslation } from 'react-i18next'
import { OverviewKpiCard } from '@/features/overview/components/overview-kpi-card'
import type {
  OverviewKpiId,
  OverviewKpiMetric,
  OverviewKpiSecondary,
} from '@/features/overview/types/overview.types'

const KPI_LABEL_KEYS: Record<OverviewKpiId, string> = {
  totalUsers: 'overview.kpis.totalUsers',
  companies: 'overview.kpis.companies',
  liveListings: 'overview.kpis.liveListings',
  applications: 'overview.kpis.applications',
  supplierRequests: 'overview.kpis.supplierRequests',
}

type OverviewKpiGridProps = {
  kpis: readonly OverviewKpiMetric[] | undefined
  isLoading?: boolean
}

function formatKpiValue(value: number, locale: string): string {
  return new Intl.NumberFormat(locale).format(value)
}

function formatSecondaryLabel(
  secondary: OverviewKpiSecondary | null,
  t: (key: string, options?: Record<string, string | number>) => string,
): string {
  if (!secondary) return ''
  switch (secondary.kind) {
    case 'percentVsPrevious':
      return secondary.display === 'new'
        ? t('overview.kpis.secondary.newVsPrevious')
        : t('overview.kpis.secondary.percentVsPrevious', {
            value: secondary.value > 0 ? `+${secondary.value}` : String(secondary.value),
          })
    case 'verifiedCount':
      return t('overview.kpis.secondary.verifiedCount', {
        count: secondary.value,
      })
    case 'newInRange':
      return t('overview.kpis.secondary.newInRange', {
        value: secondary.value,
      })
  }
}

const KPI_SKELETON_IDS: OverviewKpiId[] = [
  'totalUsers',
  'companies',
  'liveListings',
  'applications',
  'supplierRequests',
]

export function OverviewKpiGrid({
  kpis,
  isLoading = false,
}: OverviewKpiGridProps) {
  const { t, i18n } = useTranslation()
  const isArabic = i18n.resolvedLanguage?.startsWith('ar') ?? false
  const numberLocale = isArabic ? 'ar' : 'en'

  const items = isLoading
    ? KPI_SKELETON_IDS.map((id) => ({
        id,
        title: t(KPI_LABEL_KEYS[id]),
        value: '',
        secondaryLabel: '',
        isLoading: true,
      }))
    : (kpis ?? []).map((kpi) => ({
        id: kpi.id,
        title: t(KPI_LABEL_KEYS[kpi.id]),
        value: formatKpiValue(kpi.value, numberLocale),
        secondaryLabel: formatSecondaryLabel(kpi.secondary, t),
        isLoading: false,
      }))

  return (
    <section
      aria-label={t('overview.kpis.sectionLabel')}
      className="grid grid-cols-2 gap-3 xl:grid-cols-5"
    >
      {items.map((item) => (
        <OverviewKpiCard
          key={item.id}
          title={item.title}
          value={item.value}
          secondaryLabel={item.secondaryLabel}
          isLoading={item.isLoading}
        />
      ))}
    </section>
  )
}
