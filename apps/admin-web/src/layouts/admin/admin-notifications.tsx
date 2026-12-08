import { motion, useReducedMotion } from 'framer-motion'
import {
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  Gift,
  Inbox,
  Newspaper,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  notificationLink,
  type StaffNotification,
} from '@/features/notifications/api/get-notifications'
import {
  useNotifications,
  useSeenNotifications,
} from '@/features/notifications/hooks/use-notifications'
import { useDateFormat } from '@/lib/format'
import { cn } from '@/lib/utils'
import { AdminGlassIconButton } from './admin-glass-icon-button'

const ICONS: Record<StaffNotification['type'], LucideIcon> = {
  OPPORTUNITY_REVIEW: BriefcaseBusiness,
  VERIFICATION: ShieldCheck,
  APPLICATION: Inbox,
  EVENT: CalendarDays,
  NEWS: Newspaper,
  REWARD: Gift,
  POINTS: Gift,
  SYSTEM: Bell,
}

/** The bell: the signed-in staff member's own items from `GET /notifications`. */
export function AdminNotifications() {
  const { t } = useTranslation()
  const reduceMotion = useReducedMotion()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const format = useDateFormat()
  const notifications = useNotifications()
  const { isUnread, markAllSeen, markOpened } = useSeenNotifications()
  const items = notifications.data ?? []
  const unread = items.filter(isUnread).length
  // Times are relative to the last refresh (refreshed every minute).
  const now = notifications.dataUpdatedAt

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <AdminGlassIconButton
          aria-label={t('header.notifications')}
          title={t('header.notifications')}
        >
          <motion.span
            className="inline-flex"
            animate={
              open || reduceMotion
                ? { rotate: 0 }
                : unread > 0
                  ? { rotate: [0, -12, 10, -6, 0] }
                  : undefined
            }
            transition={
              unread > 0 && !open && !reduceMotion
                ? { duration: 0.7, repeat: Infinity, repeatDelay: 2.4 }
                : { duration: 0.2 }
            }
          >
            <Bell className="size-[19px] stroke-[1.8]" aria-hidden="true" />
          </motion.span>
          {unread > 0 ? (
            <motion.span
              className="absolute top-1.5 end-1.5 size-2.5 rounded-full bg-primary shadow-[0_0_0_2px_rgba(255,255,255,0.65)]"
              aria-hidden="true"
              animate={
                reduceMotion
                  ? undefined
                  : { scale: [1, 1.28, 1], opacity: [1, 0.75, 1] }
              }
              transition={{
                duration: 1.5,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            />
          ) : null}
        </AdminGlassIconButton>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[340px] gap-0 p-1.5">
        <div className="flex items-center justify-between px-2 py-1.5 text-[13px]">
          <b className="font-bold text-foreground">{t('header.notifications')}</b>
          {unread > 0 ? (
            <button
              type="button"
              className="border-0 bg-transparent p-0 text-xs font-bold text-accent-foreground"
              onClick={() => markAllSeen(items[0]?.created_at)}
            >
              {t('header.markAllAsRead')}
            </button>
          ) : null}
        </div>

        {notifications.isPending ? (
          <span className="block px-2 py-3 text-[13px] text-muted-foreground">
            {t('header.notificationsLoading')}
          </span>
        ) : notifications.isError && items.length === 0 ? (
          <span className="block px-2 py-3 text-[13px] text-muted-foreground">
            {t('header.notificationsError')}
          </span>
        ) : items.length === 0 ? (
          <span className="block px-2 py-3 text-[13px] text-muted-foreground">
            {t('header.notificationsEmpty')}
          </span>
        ) : (
          <div className="max-h-[420px] overflow-y-auto">
            {items.map((notice) => {
              const Icon = ICONS[notice.type] ?? Bell
              const unreadItem = isUnread(notice)
              const to = notificationLink(notice)

              return (
                <button
                  key={notice.id}
                  type="button"
                  disabled={!to}
                  className={cn(
                    'flex w-full items-start gap-2.5 rounded-md px-2 py-2 text-start text-[12.5px] leading-[18px] text-muted-foreground hover:bg-muted disabled:cursor-default disabled:hover:bg-transparent',
                    unreadItem && 'font-bold text-foreground',
                  )}
                  onClick={() => {
                    markOpened(notice.id)
                    setOpen(false)
                    if (to) navigate(to)
                  }}
                >
                  <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                    <Icon className="size-[15px] stroke-[1.8]" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block">{notice.title}</span>
                    {notice.body ? (
                      <span className="block font-normal text-muted-foreground">
                        {notice.body}
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0 text-[11px] font-medium text-muted-foreground whitespace-nowrap">
                    {format.relative(notice.created_at, now)}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
