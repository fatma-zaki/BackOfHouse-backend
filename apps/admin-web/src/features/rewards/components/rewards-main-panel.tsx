import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Card, CardContent } from '@/components/ui/card'
import {
  REWARDS_TAB_IDS,
  type RewardsTabId,
} from '@/features/rewards/types/rewards.types'
import { cn } from '@/lib/utils'

type RewardsMainPanelProps = {
  tab: RewardsTabId
  onTabChange: (tab: RewardsTabId) => void
  /** Filters shown next to the tabs on the ledger. */
  toolbar?: ReactNode
  /** The ledger table. */
  ledger: ReactNode
}

export function RewardsMainPanel({
  tab,
  onTabChange,
  toolbar,
  ledger,
}: RewardsMainPanelProps) {
  const { t } = useTranslation()

  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0 shadow-sm">
      <div className="flex flex-col gap-3 border-b border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label={t('rewards.tabs.label')}
          className="flex max-w-full items-center gap-1 overflow-x-auto rounded-[22px] bg-primary/10 p-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {REWARDS_TAB_IDS.map((tabId) => {
            const selected = tab === tabId
            return (
              <button
                key={tabId}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onTabChange(tabId)}
                className={cn(
                  'h-8 shrink-0 rounded-2xl px-3.5 text-xs font-bold whitespace-nowrap transition-colors',
                  selected
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'bg-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {t(`rewards.tabs.${tabId}`)}
              </button>
            )
          })}
        </div>
        {tab === 'ledger' ? toolbar : null}
      </div>

      <CardContent className="px-0 py-0">
        {tab === 'ledger' ? (
          ledger
        ) : (
          // The rewards catalog and redemptions arrive with backend Phase 6C.
          <p className="px-4 py-12 text-center text-sm text-muted-foreground">
            {t('rewards.states.comingSoon')}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
