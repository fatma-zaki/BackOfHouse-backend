import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

type AdminUser = AdminSchema<'AdminUser'>
export type InviteBody = AdminSchema<'InviteRequest'>
export type TeamUpdateBody = {
  role?: AdminUser['role']
  status?: 'ACTIVE' | 'DISABLED'
}

/** `POST /team/invites` (team.manage): a staff account with status INVITED. */
export async function inviteTeammate(body: InviteBody): Promise<AdminUser> {
  const { data } = await adminApi.post<{ data: AdminUser }>(
    '/team/invites',
    body,
  )
  return data.data
}

/** `PATCH /team/{id}` (team.manage). A role change or DISABLED ends their sessions. */
export async function updateTeammate(
  id: string,
  body: TeamUpdateBody,
): Promise<AdminUser> {
  const { data } = await adminApi.patch<{ data: AdminUser }>(
    `/team/${id}`,
    body,
  )
  return data.data
}

/** `DELETE /team/invites/{id}` (team.manage). */
export async function cancelInvite(id: string): Promise<void> {
  await adminApi.delete(`/team/invites/${id}`)
}
