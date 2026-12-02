import { initialsOf } from '@/features/auth/lib/roles'
import type {
  VerificationApplicantTypeId,
  VerificationAvatarTone,
  VerificationRequestDetail,
  VerificationRow,
  VerificationTabId,
} from '@/features/verification/types/verification.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

type ApiRequest = AdminSchema<'VerificationRequest'>
type ApiStatus = ApiRequest['status']

/** The statuses behind each tab. The API filters one status at a time. */
export const TAB_STATUSES: Record<VerificationTabId, ApiStatus[]> = {
  waiting: ['PENDING'],
  moreInfo: ['MORE_INFO'],
  decided: ['APPROVED', 'REJECTED'],
}

const KIND: Record<string, VerificationApplicantTypeId> = {
  INDIVIDUAL: 'pro',
  PROFESSIONAL: 'pro',
  STUDENT: 'student',
  COMPANY: 'company',
}

const TONES: readonly VerificationAvatarTone[] = [
  'violet',
  'sky',
  'mint',
  'amber',
  'rose',
]

function toneFor(id: string): VerificationAvatarTone {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return TONES[Math.abs(hash) % TONES.length]
}

export function toRow(request: ApiRequest): VerificationRow {
  const name = request.subject?.name ?? request.requested_by?.full_name ?? '—'
  return {
    id: request.id,
    subjectId: request.subject?.id ?? null,
    subjectType: request.subject_type,
    name,
    initials: initialsOf(name),
    avatarTone: toneFor(request.id),
    applicantTypeId:
      KIND[request.subject?.kind ?? ''] ??
      (request.subject_type === 'COMPANY' ? 'company' : 'pro'),
    status: request.status,
    city: request.requested_by?.city ?? null,
    dueAt: request.due_at ?? null,
    createdAt: request.created_at ?? null,
    decisionNote: request.decision_note ?? null,
    decidedBy: request.decided_by ?? null,
  }
}

const LIST_SIZE = 50

/** One tab of `GET /verification-requests` (verification.view), oldest due first. */
export async function getVerificationList(
  tab: VerificationTabId,
): Promise<VerificationRow[]> {
  const pages = await Promise.all(
    TAB_STATUSES[tab].map((status) =>
      adminApi.get<{ data: ApiRequest[] }>('/verification-requests', {
        params: {
          status,
          page_size: LIST_SIZE,
          sort: tab === 'decided' ? '-created_at' : 'due_at',
        },
      }),
    ),
  )
  const rows = pages.flatMap((page) => page.data.data.map(toRow))
  // Open requests: the soonest due first. Decided: the newest first.
  return tab === 'decided'
    ? rows.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    : rows.sort((a, b) => (a.dueAt ?? '').localeCompare(b.dueAt ?? ''))
}

/** Totals per tab, from each status's page meta. */
export async function getVerificationCounts(): Promise<
  Record<VerificationTabId, number>
> {
  const statuses: ApiStatus[] = ['PENDING', 'MORE_INFO', 'APPROVED', 'REJECTED']
  const totals = await Promise.all(
    statuses.map((status) =>
      adminApi
        .get<{ meta: AdminSchema<'PageMeta'> }>('/verification-requests', {
          params: { status, page_size: 1 },
        })
        .then((response) => response.data.meta.total),
    ),
  )
  const [pending, moreInfo, approved, rejected] = totals
  return { waiting: pending, moreInfo, decided: approved + rejected }
}

/**
 * `GET /verification-requests/{id}`: checks and documents with signed URLs that
 * expire after 5 minutes. Each document view is audited, so load it only when opened.
 */
export async function getVerificationDetail(
  id: string,
): Promise<VerificationRequestDetail> {
  const { data } = await adminApi.get<{ data: ApiRequest }>(
    `/verification-requests/${id}`,
  )
  const request = data.data
  return {
    ...toRow(request),
    requestedBy: request.requested_by?.full_name ?? null,
    checks: (request.checks ?? []).map((check) => ({
      key: check.key,
      result: check.result,
      message: check.message,
    })),
    documents: (request.documents ?? []).map((doc, index) => ({
      id: doc.upload?.id ?? `${request.id}-${index}`,
      kind: doc.kind ?? '',
      url: doc.upload?.url ?? '',
      mime: doc.upload?.mime ?? '',
      size: doc.upload?.size ?? 0,
    })),
  }
}

export type VerificationDecision = 'approve' | 'reject' | 'moreInfo'

/**
 * Approve (`note` optional), reject or ask for more info (`message` required, shown
 * to the member). verification.decide.
 */
export async function decideVerification(
  id: string,
  decision: VerificationDecision,
  text: string,
): Promise<void> {
  switch (decision) {
    case 'approve':
      await adminApi.post(
        `/verification-requests/${id}/approve`,
        text ? { note: text } : {},
      )
      return
    case 'reject':
      await adminApi.post(`/verification-requests/${id}/reject`, {
        message: text,
      })
      return
    case 'moreInfo':
      await adminApi.post(`/verification-requests/${id}/request-info`, {
        message: text,
      })
  }
}
