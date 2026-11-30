import { formatDistanceToNowStrict, isToday, isYesterday } from 'date-fns'
import { ar as dateFnsAr } from 'date-fns/locale/ar'
import { enUS as dateFnsEnUS } from 'date-fns/locale/en-US'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

const FIVE_MINUTES = 5 * 60_000

/**
 * Date formatting in the UI language, for API timestamps (ISO strings).
 * `relative` needs `common.time.*` copy: "now" and "yesterday".
 */
export function useDateFormat() {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'en'

  return useMemo(() => {
    const locale = language.startsWith('ar') ? dateFnsAr : dateFnsEnUS
    const date = (iso: string, options: Intl.DateTimeFormatOptions) =>
      new Date(iso).toLocaleDateString(language, options)

    return {
      /** "Sep 26" */
      shortDate: (iso: string) => date(iso, { day: 'numeric', month: 'short' }),
      /** "Sep 26, 2026" */
      fullDate: (iso: string) =>
        date(iso, { day: 'numeric', month: 'short', year: 'numeric' }),
      /** "Sep 2026" */
      monthYear: (iso: string) =>
        date(iso, { month: 'short', year: 'numeric' }),
      /** "Now", "3 hours ago", "Yesterday", then a short date. */
      relative: (iso: string, now: number) => {
        const at = new Date(iso)
        if (now - at.getTime() < FIVE_MINUTES) return t('time.now')
        if (isToday(at)) {
          return formatDistanceToNowStrict(at, { addSuffix: true, locale })
        }
        if (isYesterday(at)) return t('time.yesterday')
        return date(iso, { day: 'numeric', month: 'short' })
      },
    }
  }, [language, t])
}
