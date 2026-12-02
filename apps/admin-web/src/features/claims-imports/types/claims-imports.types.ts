export type ClaimsTabId = 'open' | 'decided'

export const CLAIMS_TAB_IDS: readonly ClaimsTabId[] = [
  'open',
  'decided',
] as const

export type ClaimEvidenceId =
  | 'domainMatches'
  | 'needsDocuments'
  | 'documentsProvided'
  | 'approved'
  | 'rejected'

export type ClaimAvatarTone =
  'violet' | 'sky' | 'mint' | 'amber' | 'rose' | 'slate'

/** A page claim from `GET /claims`. */
export type ClaimRow = {
  id: string
  status: 'OPEN' | 'APPROVED' | 'REJECTED'
  companyName: string
  companyCity: string | null
  initials: string
  avatarTone: ClaimAvatarTone
  claimantName: string
  email: string
  /** Open claims show the evidence; decided ones show the decision. */
  evidenceId: ClaimEvidenceId
  createdAt: string | null
}

export type ImportStatusId = 'processing' | 'doneWithErrors' | 'done'

export type ImportTemplateId = 'companies' | 'events' | 'users' | 'attendance'

export const IMPORT_TEMPLATE_IDS: readonly ImportTemplateId[] = [
  'companies',
  'events',
  'users',
  'attendance',
] as const

export type RecentImportRow = {
  id: string
  fileNameKey: string
  statusId: ImportStatusId
  progressPercent: number
  detailKey: string
  showErrorReportLink?: boolean
}

/** Imports have no API yet (contracts/admin Phase 7): demo rows. */
export type ImportsDemoData = {
  recentImports: readonly RecentImportRow[]
}
