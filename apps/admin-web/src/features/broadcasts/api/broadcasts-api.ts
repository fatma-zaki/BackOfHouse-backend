import type {
  AudienceRules,
  Broadcast,
  BroadcastInput,
  CityOption,
} from '@/features/broadcasts/types/broadcasts.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

/** `GET /broadcasts` (broadcasts.view): newest first. */
export async function listBroadcasts(): Promise<Broadcast[]> {
  const { data } = await adminApi.get<{ data: Broadcast[] }>('/broadcasts', {
    params: { page_size: 50, sort: '-created_at' },
  })
  return data.data
}

/** `POST /broadcasts` (broadcasts.manage): a draft. */
export async function createBroadcast(input: BroadcastInput): Promise<Broadcast> {
  const { data } = await adminApi.post<{ data: Broadcast }>('/broadcasts', input)
  return data.data
}

/** `PATCH /broadcasts/{id}`: drafts and scheduled broadcasts. */
export async function updateBroadcast(
  id: string,
  input: BroadcastInput,
): Promise<Broadcast> {
  const { data } = await adminApi.patch<{ data: Broadcast }>(
    `/broadcasts/${id}`,
    input,
  )
  return data.data
}

/** `POST /broadcasts/{id}/schedule`: `sendAt` null sends within a minute. */
export async function scheduleBroadcast(
  id: string,
  sendAt: string | null,
): Promise<Broadcast> {
  const { data } = await adminApi.post<{ data: Broadcast }>(
    `/broadcasts/${id}/schedule`,
    { send_at: sendAt },
  )
  return data.data
}

export async function cancelBroadcast(id: string): Promise<Broadcast> {
  const { data } = await adminApi.post<{ data: Broadcast }>(
    `/broadcasts/${id}/cancel`,
  )
  return data.data
}

/** `POST /broadcasts/{id}/test`: to the caller's bell (and email when the broadcast uses email). */
export async function sendBroadcastTest(id: string): Promise<void> {
  await adminApi.post(`/broadcasts/${id}/test`)
}

/** `POST /broadcasts/estimate`: members the rules reach now. */
export async function estimateReach(body: {
  audience: AudienceRules
  marketing: boolean
}): Promise<number> {
  const { data } = await adminApi.post<{ data: { reach?: number } }>(
    '/broadcasts/estimate',
    body,
  )
  return data.data.reach ?? 0
}

/** The cities list (`GET /taxonomy/cities`) for city rules. */
export async function getCities(): Promise<CityOption[]> {
  const { data } = await adminApi.get<{ data: AdminSchema<'TaxonomyItem'>[] }>(
    '/taxonomy/cities',
  )
  return data.data
    .filter((item) => item.active !== false)
    .map((item) => ({
      id: item.id,
      en: item.name.en ?? '',
      ar: item.name.ar ?? '',
    }))
    .filter((city) => city.en !== '')
}
