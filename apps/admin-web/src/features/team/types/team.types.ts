import type { AdminSchema } from '@/lib/admin-api'

export type TeamAvatarTone =
  'violet' | 'sky' | 'mint' | 'amber' | 'rose' | 'slate'

export type TeamRoleId =
  'superAdmin' | 'reviewer' | 'editor' | 'support' | 'analyst'

export type TeamPermissionLevel = 'allowed' | 'viewOnly' | 'none'

export type ApiStaffRole = AdminSchema<'AdminUser'>['role']
export type ApiStaffStatus = AdminSchema<'AdminUser'>['status']

/** A staff account from `GET /team`, ready for the table. */
export type TeamAdminRow = {
  id: string
  name: string
  email: string
  initials: string
  avatarTone: TeamAvatarTone
  roleId: TeamRoleId
  apiRole: ApiStaffRole
  status: ApiStaffStatus
  lastActiveAt: string | null
  invitedAt: string | null
}

export type TeamPermissionRow = {
  id: string
  permissionKey: string
  access: Record<TeamRoleId, TeamPermissionLevel>
}

export type TeamDashboardData = {
  admins: TeamAdminRow[]
  permissions: TeamPermissionRow[]
}

export const TEAM_ROLE_IDS = [
  'superAdmin',
  'reviewer',
  'editor',
  'support',
  'analyst',
] as const satisfies readonly TeamRoleId[]

export const API_STAFF_ROLES = [
  'SUPER_ADMIN',
  'REVIEWER',
  'EDITOR',
  'SUPPORT',
  'ANALYST',
] as const satisfies readonly ApiStaffRole[]
