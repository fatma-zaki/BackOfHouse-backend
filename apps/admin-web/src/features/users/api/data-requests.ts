import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

export type DataRequest = AdminSchema<'DataRequest'>
export type DataRequestType = DataRequest['type']

/** `GET /users/{id}/data-requests` (users.data_requests). */
export async function getDataRequests(userId: string): Promise<DataRequest[]> {
  const { data } = await adminApi.get<{ data: DataRequest[] }>(`/users/${userId}/data-requests`)
  return data.data
}

/** `POST /users/{id}/data-requests`: answered by a background job within minutes. */
export async function createDataRequest(userId: string, type: DataRequestType): Promise<void> {
  await adminApi.post(`/users/${userId}/data-requests`, { type })
}
