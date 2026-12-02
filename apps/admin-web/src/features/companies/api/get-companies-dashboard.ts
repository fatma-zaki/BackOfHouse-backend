import { initialsOf } from '@/features/auth/lib/roles'
import type {
  CompaniesDashboardData,
  CompaniesSortId,
  CompaniesTabId,
  CompanyAvatarTone,
  CompanyCategory,
  CompanyDetail,
  CompanyRow,
} from '@/features/companies/types/companies.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

type CompanyAdmin = AdminSchema<'CompanyAdmin'>
type Kpi = AdminSchema<'Kpi'>

export type CompaniesFilters = {
  tab: CompaniesTabId
  city: string
  category: CompanyCategory | 'all'
  sort: CompaniesSortId
  q: string
  page: number
  pageSize: number
}

const SORT: Record<CompaniesSortId, string> = {
  newest: '-created_at',
  mostFollowers: '-followers',
  name: 'name',
}

const TONES: readonly CompanyAvatarTone[] = [
  'violet',
  'sky',
  'mint',
  'amber',
  'rose',
]

function toneFor(id: string): CompanyAvatarTone {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return TONES[Math.abs(hash) % TONES.length]
}

export function toCompanyRow(company: CompanyAdmin): CompanyRow {
  const suspended = company.status === 'SUSPENDED'
  const verified = company.verification === 'VERIFIED'
  return {
    id: company.id,
    name: company.name,
    initials: initialsOf(company.name),
    avatarTone: suspended ? 'slate' : toneFor(company.id),
    category: company.category ?? null,
    industry: company.industry ?? null,
    city: company.city ?? null,
    followers: company.followers ?? 0,
    createdAt: company.created_at ?? null,
    verified,
    verifiedAt: company.verified_at ?? null,
    verifiedBy: company.verified_by ?? null,
    suspended,
    featuredToWatch: company.featured_to_watch ?? false,
    verificationStatusId: suspended
      ? 'suspended'
      : verified
        ? 'verified'
        : company.verification === 'PENDING'
          ? 'pending'
          : 'notVerified',
  }
}

const toKpis = (kpis: Kpi[] | undefined) =>
  (kpis ?? []).map((kpi) => ({ key: kpi.key, value: kpi.value }))

/** `GET /companies` (companies.view): one page, plus the KPI totals. */
export async function getCompaniesDashboard(
  filters: CompaniesFilters,
): Promise<CompaniesDashboardData> {
  const params: Record<string, string | number> = {
    page: filters.page,
    page_size: filters.pageSize,
    sort: SORT[filters.sort],
  }
  if (filters.tab === 'verified') params.verification = 'VERIFIED'
  if (filters.tab === 'notVerified') params.verification = 'NONE'
  if (filters.tab === 'suspended') params.status = 'SUSPENDED'
  if (filters.city !== 'all') params.city = filters.city
  if (filters.category !== 'all') params.category = filters.category
  if (filters.q.trim()) params.q = filters.q.trim()

  const { data } = await adminApi.get<{
    data: CompanyAdmin[]
    meta: AdminSchema<'PageMeta'>
    kpis?: Kpi[]
  }>('/companies', { params })

  return {
    companies: data.data.map(toCompanyRow),
    total: data.meta.total,
    kpis: toKpis(data.kpis),
  }
}

/** `GET /companies/{id}`, with the actions this staff member may take. */
export async function getCompanyDetail(id: string): Promise<CompanyDetail> {
  const { data } = await adminApi.get<{
    data: { company: CompanyAdmin; kpis?: Kpi[]; allowed_actions?: string[] }
  }>(`/companies/${id}`)
  return {
    company: toCompanyRow(data.data.company),
    kpis: toKpis(data.data.kpis),
    allowedActions: data.data.allowed_actions ?? [],
  }
}

/** `PATCH /companies/{id}`: featuring needs companies.feature (Super admin). */
export async function setFeatured(
  id: string,
  featured: boolean,
): Promise<void> {
  await adminApi.patch(`/companies/${id}`, { featured_to_watch: featured })
}

/** `POST /companies/{id}/suspend` (accounts.suspend): suspends the Company Account. */
export async function suspendCompany(
  id: string,
  reason: string,
): Promise<void> {
  await adminApi.post(`/companies/${id}/suspend`, { reason })
}

/** `POST /companies/{id}/verification/remove` (verification.decide). */
export async function removeCompanyVerification(
  id: string,
  reason: string,
): Promise<void> {
  await adminApi.post(`/companies/${id}/verification/remove`, { reason })
}
