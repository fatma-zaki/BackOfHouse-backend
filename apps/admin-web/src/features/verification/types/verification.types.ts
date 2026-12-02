import type { AdminSchema } from '@/lib/admin-api'

export type VerificationTabId = 'waiting' | 'moreInfo' | 'decided'

export type VerificationApplicantTypeId = 'company' | 'pro' | 'student'

export type VerificationAvatarTone =
  'violet' | 'sky' | 'mint' | 'amber' | 'rose' | 'slate'

export type VerificationStatus = AdminSchema<'VerificationRequest'>['status']

/** A row of `GET /verification-requests`. */
export type VerificationRow = {
  id: string
  subjectId: string | null
  subjectType: 'USER' | 'COMPANY'
  name: string
  initials: string
  avatarTone: VerificationAvatarTone
  applicantTypeId: VerificationApplicantTypeId
  status: VerificationStatus
  city: string | null
  /** Review SLA: when a decision is due. */
  dueAt: string | null
  createdAt: string | null
  decisionNote: string | null
  decidedBy: string | null
}

export type VerificationCheck = {
  key: string
  result: 'PASS' | 'WARN' | 'FAIL'
  /** Written by the API, in English. */
  message: string
}

/** A document with a signed URL that expires after 5 minutes. */
export type VerificationDocument = {
  id: string
  kind: string
  url: string
  mime: string
  size: number
}

/** `GET /verification-requests/{id}`. */
export type VerificationRequestDetail = VerificationRow & {
  requestedBy: string | null
  checks: VerificationCheck[]
  documents: VerificationDocument[]
}
