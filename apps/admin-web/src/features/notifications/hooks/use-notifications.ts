import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type StaffNotification,
} from '@/features/notifications/api/get-notifications'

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

export const isUnread = (n: StaffNotification) => !n.read_at

/**
 * Read state lives on the server (`POST /notifications/{id}/read`, `/read-all`). The bell
 * updates at once and refetches afterwards; a failed call puts the items back.
 */
export function useMarkNotificationsRead() {
  const queryClient = useQueryClient()

  const markLocally = (ids: ReadonlySet<string> | 'all') => {
    const at = new Date().toISOString()
    const snapshot = queryClient.getQueriesData<StaffNotification[]>({
      queryKey: notificationsKeys.all,
    })
    queryClient.setQueriesData<StaffNotification[]>(
      { queryKey: notificationsKeys.all },
      (items) =>
        items?.map((n) =>
          !n.read_at && (ids === 'all' || ids.has(n.id))
            ? { ...n, read_at: at }
            : n,
        ),
    )
    return snapshot
  }

  const settle = {
    onError: (
      _error: unknown,
      _vars: unknown,
      snapshot: [readonly unknown[], StaffNotification[] | undefined][] | undefined,
    ) => {
      snapshot?.forEach(([key, data]) => queryClient.setQueryData(key, data))
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: notificationsKeys.all }),
  }

  const one = useMutation({
    mutationFn: markNotificationRead,
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: notificationsKeys.all })
      return markLocally(new Set([id]))
    },
    ...settle,
  })

  const all = useMutation({
    mutationFn: markAllNotificationsRead,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: notificationsKeys.all })
      return markLocally('all')
    },
    ...settle,
  })

  return {
    markRead: (id: string) => one.mutate(id),
    markAllRead: () => all.mutate(),
  }
}
