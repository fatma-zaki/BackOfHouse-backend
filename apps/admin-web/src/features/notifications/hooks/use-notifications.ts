import { useQuery } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getNotifications } from '@/features/notifications/api/get-notifications'

const SEEN_KEY = 'boh.admin.notifications.seenAt'
const REFRESH_MS = 60_000

export const notificationsKeys = {
  all: ['notifications'] as const,
  list: (language: string) => [...notificationsKeys.all, language] as const,
}

/** The bell, refreshed every minute while the tab is open. */
export function useNotifications() {
  const { i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'en'
  return useQuery({
    queryKey: notificationsKeys.list(language),
    queryFn: () => getNotifications(language),
    refetchInterval: REFRESH_MS,
    staleTime: REFRESH_MS / 2,
  })
}

function readSeenAt(): number {
  try {
    return Number(localStorage.getItem(SEEN_KEY) ?? 0) || 0
  } catch {
    return 0
  }
}

/**
 * Read state kept in this browser: the API has no "mark as read" yet, so items newer
 * than the last "mark all as read" (and not opened) count as unread.
 */
export function useSeenNotifications() {
  const [seenAt, setSeenAt] = useState(readSeenAt)
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set())

  const isUnread = useCallback(
    (n: { id: string; created_at: string; read_at?: string | null }) =>
      !n.read_at &&
      !opened.has(n.id) &&
      new Date(n.created_at).getTime() > seenAt,
    [opened, seenAt],
  )

  const markAllSeen = useCallback((newest: string | undefined) => {
    const at = newest ? new Date(newest).getTime() : Date.now()
    setSeenAt(at)
    try {
      localStorage.setItem(SEEN_KEY, String(at))
    } catch {
      // Private mode: read state lasts for this page only.
    }
  }, [])

  const markOpened = useCallback((id: string) => {
    setOpened((current) => new Set(current).add(id))
  }, [])

  return { isUnread, markAllSeen, markOpened }
}
