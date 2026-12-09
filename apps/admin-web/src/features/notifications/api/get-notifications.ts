import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

export type StaffNotification = AdminSchema<'Notification'>

/**
 * `GET /notifications`: the signed-in staff member's bell, newest first. Titles are
 * rendered by the API in the language asked for.
 */
export async function getNotifications(
  language: string,
): Promise<StaffNotification[]> {
  const { data } = await adminApi.get<{ data: StaffNotification[] }>(
    '/notifications',
    {
      params: { limit: 20 },
      headers: { 'Accept-Language': language.startsWith('ar') ? 'ar' : 'en' },
    },
  )
  return data.data
}

/** Where an item leads in the back office. */
export function notificationLink(n: StaffNotification): string | null {
  const data = n.data ?? {}
  switch (n.type) {
    case 'OPPORTUNITY_REVIEW':
      return '/admin/listings'
    case 'VERIFICATION':
      return '/admin/verification'
    case 'APPLICATION':
      return '/admin/applications'
    case 'EVENT':
      return '/admin/events'
    case 'NEWS':
      return '/admin/news'
    case 'REWARD':
    case 'POINTS':
      return '/admin/rewards'
    default:
      if (typeof data.ticket_id === 'string') {
        return `/admin/support?ticket=${data.ticket_id}`
      }
      return typeof data.user_id === 'string'
        ? `/admin/users/${data.user_id}`
        : null
  }
}

/** `POST /notifications/{id}/read`: one of the staff member's own items. */
export async function markNotificationRead(id: string): Promise<void> {
  await adminApi.post(`/notifications/${id}/read`)
}

/** `POST /notifications/read-all`. */
export async function markAllNotificationsRead(): Promise<void> {
  await adminApi.post('/notifications/read-all')
}
