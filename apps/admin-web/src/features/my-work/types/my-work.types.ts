import type { AdminSchema } from '@/lib/admin-api'

export type ApiKpi = AdminSchema<'Kpi'>
export type ApiReviewerHome = AdminSchema<'ReviewerHome'>
export type ApiQueueItem = AdminSchema<'QueueItem'>
export type ApiEditorDesk = AdminSchema<'EditorDesk'>
export type ApiSupportHome = AdminSchema<'SupportHome'>
export type ApiAnalystHome = AdminSchema<'AnalystHome'>

/** `GET /my-work/reviewer?kind=`. */
export type QueueKind = 'ALL' | 'OPPORTUNITY' | 'VERIFICATION' | 'REPORT' | 'CLAIM'
export const QUEUE_KINDS: readonly QueueKind[] = ['ALL', 'OPPORTUNITY', 'VERIFICATION', 'REPORT', 'CLAIM']

/** `GET /my-work/support?view=`. */
export type SupportHomeView = 'MINE' | 'SHARED' | 'WAITING'
export const SUPPORT_HOME_VIEWS: readonly SupportHomeView[] = ['MINE', 'SHARED', 'WAITING']

/** A KPI card, already worded. */
export type MyWorkKpi = {
  id: string
  label: string
  value: string
  description?: string
}

export type MyWorkMeter = {
  id: string
  label: string
  value: number
}

export type MyWorkCapability = {
  id: string
  text: string
  allowed: boolean
}
