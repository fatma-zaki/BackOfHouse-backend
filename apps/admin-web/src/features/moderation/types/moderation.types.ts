import type { AdminSchema } from '@/lib/admin-api'

export type ModerationTabId = 'open' | 'autoFlagged' | 'resolved'

export type ModerationContentTypeId =
  'listing' | 'profile' | 'project' | 'company'

export type ModerationStatusId =
  | 'open'
  | 'autoFlagged'
  | 'resolvedWarned'
  | 'resolvedDismissed'
  | 'resolvedRemoved'
  | 'resolvedSuspended'

export type ModerationAction = NonNullable<
  AdminSchema<'ModerationActionRequest'>['action']
>

/** contracts/admin report reasons (moderation report form). */
export const REPORT_REASONS = [
  'SPAM',
  'SCAM',
  'FAKE_PROFILE',
  'INAPPROPRIATE',
  'HARASSMENT',
  'OTHER',
] as const

export type ModerationReportReason = {
  reason: string
  count: number
}

export type ModerationNote = {
  text: string
  by: string | null
}

/** A case from `GET /moderation/cases`. */
export type ModerationReport = {
  id: string
  title: string
  /** The member or Company Account answerable for the content. */
  owner: string | null
  targetType: string
  contentTypeId: ModerationContentTypeId
  reportCount: number
  createdAt: string | null
  statusId: ModerationStatusId
  autoFlagged: boolean
  preview: string | null
  reportReasons: readonly ModerationReportReason[]
  notes: readonly ModerationNote[]
  accountHistory: string | null
}
