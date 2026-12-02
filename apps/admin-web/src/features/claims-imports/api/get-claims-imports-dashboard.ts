import { initialsOf } from '@/features/auth/lib/roles'
import type {
  ClaimAvatarTone,
  ClaimEvidenceId,
  ClaimRow,
  ClaimsTabId,
} from '@/features/claims-imports/types/claims-imports.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

type PageClaim = AdminSchema<'PageClaim'>

const TAB_STATUSES: Record<ClaimsTabId, PageClaim['status'][]> = {
  open: ['OPEN'],
  decided: ['APPROVED', 'REJECTED'],
}

const EVIDENCE: Record<string, ClaimEvidenceId> = {
  DOMAIN_MATCH: 'domainMatches',
  NEEDS_DOCUMENTS: 'needsDocuments',
  DOCUMENTS_PROVIDED: 'documentsProvided',
}

const TONES: readonly ClaimAvatarTone[] = [
  'violet',
  'sky',
  'mint',
  'amber',
  'rose',
]

function toneFor(id: string): ClaimAvatarTone {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return TONES[Math.abs(hash) % TONES.length]
}

function toClaimRow(claim: PageClaim): ClaimRow {
  return {
    id: claim.id,
    status: claim.status,
    companyName: claim.company.name,
    companyCity: claim.company.city ?? null,
    initials: initialsOf(claim.company.name),
    avatarTone: toneFor(claim.company.id),
    claimantName: claim.claimant?.full_name ?? '—',
    email: claim.email ?? '',
    evidenceId:
      claim.status === 'APPROVED'
        ? 'approved'
        : claim.status === 'REJECTED'
          ? 'rejected'
          : (EVIDENCE[claim.evidence ?? ''] ?? 'needsDocuments'),
    createdAt: claim.created_at ?? null,
  }
}

/** One tab of `GET /claims` (claims.view). Decided merges approved and rejected. */
export async function getClaims(tab: ClaimsTabId): Promise<ClaimRow[]> {
  const pages = await Promise.all(
    TAB_STATUSES[tab].map((status) =>
      adminApi.get<{ data: PageClaim[] }>('/claims', {
        params: { status, page_size: 50 },
      }),
    ),
  )
  return pages
    .flatMap((page) => page.data.data.map(toClaimRow))
    .sort((a, b) =>
      tab === 'open'
        ? (a.createdAt ?? '').localeCompare(b.createdAt ?? '')
        : (b.createdAt ?? '').localeCompare(a.createdAt ?? ''),
    )
}

/** Totals per tab, from each status's page meta. */
export async function getClaimCounts(): Promise<Record<ClaimsTabId, number>> {
  const [open, approved, rejected] = await Promise.all(
    (['OPEN', 'APPROVED', 'REJECTED'] as const).map((status) =>
      adminApi
        .get<{ meta: AdminSchema<'PageMeta'> }>('/claims', {
          params: { status, page_size: 1 },
        })
        .then((response) => response.data.meta.total),
    ),
  )
  return { open, decided: approved + rejected }
}

/** `POST /claims/{id}/approve` (claims.decide): the claimant gets the company page. */
export async function approveClaim(id: string): Promise<void> {
  await adminApi.post(`/claims/${id}/approve`)
}

/** `POST /claims/{id}/reject` (claims.decide): `message` is sent to the claimant. */
export async function rejectClaim(id: string, message: string): Promise<void> {
  await adminApi.post(`/claims/${id}/reject`, { message })
}
