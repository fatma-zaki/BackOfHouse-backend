import { useTranslation } from 'react-i18next'
import type { ApiKpi, MyWorkKpi } from '@/features/my-work/types/my-work.types'

/**
 * Words API KPIs for the cards: the label is `<namespace>.<key>`, the value is formatted
 * for the language, and a percent change becomes "+12% vs the previous 30 days".
 * Keys in `serverDisplay` show the server's pre-formatted value (e.g. "92%").
 */
export function useKpiCards(namespace: string, serverDisplay: readonly string[] = []) {
  const { t, i18n } = useTranslation()
  const number = new Intl.NumberFormat(i18n.language)
  return (kpis: readonly ApiKpi[] | undefined): MyWorkKpi[] | undefined =>
    kpis?.map((kpi) => {
      const delta = kpi.delta ?? null
      let description: string | undefined
      if (delta && kpi.key === 'satisfaction_30d') {
        description = t('myWork.kpiDelta.rated', { count: delta.value ?? 0 })
      } else if (delta?.display === 'new') {
        description = t('myWork.kpiDelta.new')
      } else if (delta) {
        const value = delta.value ?? 0
        description = t('myWork.kpiDelta.percent', { value: value > 0 ? `+${value}` : String(value) })
      }
      return {
        id: kpi.key,
        label: t(`${namespace}.${kpi.key}`),
        value: serverDisplay.includes(kpi.key) ? (kpi.display ?? String(kpi.value)) : number.format(kpi.value),
        description,
      }
    })
}
