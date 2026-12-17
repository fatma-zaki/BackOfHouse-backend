import type { AdminSchema } from '@/lib/admin-api'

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

export type ImportJob = AdminSchema<'ImportJob'>
export type ImportUpload = AdminSchema<'ImportUpload'>
export type ImportKind = ImportJob['kind']
export type ImportStatus = ImportJob['status']

export const IMPORT_KINDS: readonly ImportKind[] = [
  'COMPANIES',
  'EVENTS',
  'USERS',
  'ATTENDANCE',
]

/** Server limits (contracts/admin POST /imports/uploads). */
export const IMPORT_MAX_BYTES = 5 * 1024 * 1024

/** An event attendance can be imported for. */
export type ImportEventOption = { id: string; title: string; startsAt: string }
