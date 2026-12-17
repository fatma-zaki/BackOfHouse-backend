import { useTranslation } from 'react-i18next'

/** `openRate` is a share (0–1) of recipients who opened it in the app; null before sending. */
export function BroadcastsOpenedCell({ openRate }: { openRate: number | null }) {
  const { t } = useTranslation()

  if (openRate === null) {
    return (
      <span className="text-[13px] font-bold text-foreground">
        {t('broadcasts.table.openedEmpty')}
      </span>
    )
  }

  const percent = Math.round(Math.min(1, Math.max(0, openRate)) * 100)

  return (
    <div className="flex min-w-0 items-center justify-end gap-2.5">
      <div
        className="h-1.5 w-[4.5rem] shrink-0 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={t('broadcasts.table.openedAria', { percent })}
      >
        <div
          className="h-full rounded-full bg-primary transition-[width]"
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="shrink-0 text-[13px] font-bold tabular-nums text-foreground">
        {percent}%
      </span>
    </div>
  )
}
