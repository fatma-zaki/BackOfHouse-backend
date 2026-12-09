import { Badge } from '@/components/ui/badge'
import type { SupportTicketCategory } from '@/features/support/types/support.types'
import { cn } from '@/lib/utils'

const toneClassNames: Record<SupportTicketCategory, string> = {
  POINTS: 'border-transparent bg-primary/10 text-primary',
  COMPANY: 'border-transparent bg-success/10 text-success',
  VERIFICATION: 'border-transparent bg-warning/15 text-warning',
  ACCOUNT: 'border-transparent bg-info/10 text-info',
  OTHER: 'border-border bg-muted text-muted-foreground',
}

type SupportCategoryBadgeProps = {
  category: SupportTicketCategory
  label: string
  className?: string
}

export function SupportCategoryBadge({
  category,
  label,
  className,
}: SupportCategoryBadgeProps) {
  return (
    <Badge
      variant="outline"
      className={cn(
        'rounded-md px-1.5 py-0 text-[10px] font-bold tracking-wide uppercase',
        toneClassNames[category],
        className,
      )}
    >
      {label}
    </Badge>
  )
}
