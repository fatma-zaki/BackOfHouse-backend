import type { ReactNode } from 'react'
import {
  StatusBadge,
  type StatusBadgeStatus,
} from '@/components/shared/status-badge'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

/** A tone from the action's verb: approvals green, removals red, requests amber. */
function toneOfAction(action: string): StatusBadgeStatus | 'points' {
  if (/^(points|reward|redemption)\.|award_points/.test(action)) return 'points'
  if (/(approve|publish|unsuspend|fulfil|solve|sign_in$)/.test(action))
    return 'success'
  if (/(reject|suspend|remove|denied|cancel|close|unpublish)/.test(action))
    return 'destructive'
  if (/(request_changes|request_info|return_to_draft|reply)/.test(action))
    return 'warning'
  if (/^(export|scheduled_export)\.|view_document|contact\.view/.test(action))
    return 'info'
  return 'neutral'
}

type AuditActionBadgeProps = {
  action: string
  children: ReactNode
  className?: string
}

export function AuditActionBadge({
  action,
  children,
  className,
}: AuditActionBadgeProps) {
  const tone = toneOfAction(action)
  if (tone === 'points') {
    return (
      <Badge
        variant="outline"
        className={cn(
          'rounded-full border-transparent bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary',
          className,
        )}
      >
        {children}
      </Badge>
    )
  }
  return (
    <StatusBadge
      status={tone}
      className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-bold', className)}
    >
      {children}
    </StatusBadge>
  )
}
