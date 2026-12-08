import type {
  RedemptionRow,
  RedemptionStatus,
  RewardInput,
  RewardRow,
  RewardsKpiMetric,
} from '@/features/rewards/types/rewards.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

type ApiReward = AdminSchema<'RewardAdmin'>
type ApiRedemption = AdminSchema<'Redemption'>

function toRewardRow(r: ApiReward): RewardRow {
  return {
    id: r.id,
    title: r.title,
    titleEn: r.title_i18n?.en ?? r.title,
    titleAr: r.title_i18n?.ar ?? '',
    descriptionEn: r.description_i18n?.en ?? r.description ?? '',
    descriptionAr: r.description_i18n?.ar ?? '',
    category: r.category ?? 'LEARN',
    kind: r.kind,
    cost: r.cost,
    requiredLevel: r.required_level ?? null,
    stock: r.stock ?? null,
    redeemedCount: r.redeemed_count ?? 0,
    live: r.live ?? false,
    partner: r.partner ?? null,
    highlightDays: r.highlight_days ?? null,
    imageUrl: r.image_url ?? null,
    benefitsEn: r.benefits_i18n?.en ?? r.benefits ?? [],
    benefitsAr: r.benefits_i18n?.ar ?? [],
    stepsEn: r.steps_i18n?.en ?? r.steps ?? [],
    stepsAr: r.steps_i18n?.ar ?? [],
    noteEn: r.note_i18n?.en ?? r.note ?? '',
    noteAr: r.note_i18n?.ar ?? '',
  }
}

/** `GET /rewards` (rewards.view): the whole catalog and its KPIs. */
export async function getCatalog(): Promise<{
  rewards: RewardRow[]
  kpis: RewardsKpiMetric[]
}> {
  const { data } = await adminApi.get<{
    data: { items?: ApiReward[]; kpis?: AdminSchema<'Kpi'>[] }
  }>('/rewards')
  return {
    rewards: (data.data.items ?? []).map(toRewardRow),
    kpis: (data.data.kpis ?? []).map((kpi) => ({
      id: kpi.key,
      value: kpi.value,
    })),
  }
}

/** `POST /rewards` or `PATCH /rewards/{id}` (rewards.manage). */
export async function saveReward(
  id: string | null,
  body: Partial<RewardInput>,
): Promise<void> {
  if (id) await adminApi.patch(`/rewards/${id}`, body)
  else await adminApi.post('/rewards', body)
}

export type RedemptionFilters = {
  status: RedemptionStatus | 'all'
  page: number
  pageSize: number
}

/** `GET /redemptions` (rewards.view), newest first. */
export async function getRedemptions(
  filters: RedemptionFilters,
): Promise<{ rows: RedemptionRow[]; total: number }> {
  const { data } = await adminApi.get<{
    data: ApiRedemption[]
    meta: AdminSchema<'PageMeta'>
  }>('/redemptions', {
    params: {
      page: filters.page,
      page_size: filters.pageSize,
      ...(filters.status !== 'all' ? { status: filters.status } : {}),
    },
  })
  return {
    total: data.meta.total,
    rows: data.data.map((r) => ({
      id: r.id,
      rewardTitle: r.reward?.title ?? '—',
      rewardKind: r.reward?.kind ?? null,
      memberId: r.user?.id ?? null,
      memberName: r.user?.full_name ?? null,
      memberVerified: r.user?.verified ?? false,
      pointsSpent: r.points_spent,
      code: r.code ?? null,
      status: r.status,
      createdAt: r.created_at ?? null,
      fulfilledAt: r.fulfilled_at ?? null,
    })),
  }
}

/** `POST /redemptions/{id}/fulfil` (rewards.fulfil): only a pending one (409 otherwise). */
export async function fulfilRedemption(id: string): Promise<void> {
  await adminApi.post(`/redemptions/${id}/fulfil`)
}
