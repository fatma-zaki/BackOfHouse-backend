import { API_ROLE, initialsOf } from '@/features/auth/lib/roles'
import type {
  TeamAdminRow,
  TeamAvatarTone,
  TeamDashboardData,
  TeamPermissionLevel,
  TeamPermissionRow,
  TeamRoleId,
} from '@/features/team/types/team.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

type AdminUser = AdminSchema<'AdminUser'>
type RolePermissions = AdminSchema<'RolePermissions'>

/**
 * The rows of the permissions card, each backed by API permission keys: `full`
 * held → allowed, else `view` held → view only (GET /roles).
 */
const PERMISSION_ROWS: { id: string; full: string; view?: string }[] = [
  {
    id: 'reviewListings',
    full: 'opportunities.review',
    view: 'opportunities.view',
  },
  {
    id: 'verificationDecisions',
    full: 'verification.decide',
    view: 'verification.view',
  },
  { id: 'moderationActions', full: 'moderation.act', view: 'moderation.view' },
  { id: 'publishNews', full: 'news.manage', view: 'news.view' },
  { id: 'broadcasts', full: 'broadcasts.manage', view: 'broadcasts.view' },
  { id: 'adjustPoints', full: 'points.adjust', view: 'points.view' },
  { id: 'replyToSupport', full: 'support.reply', view: 'support.view' },
  { id: 'analyticsReports', full: 'exports.create', view: 'analytics.view' },
  { id: 'exportPersonalData', full: 'exports.personal_data' },
  { id: 'suspendAccounts', full: 'accounts.suspend' },
  { id: 'manageTeamSettings', full: 'team.manage', view: 'team.view' },
]

const AVATAR_TONES: readonly TeamAvatarTone[] = [
  'violet',
  'sky',
  'mint',
  'amber',
  'rose',
]

/** A stable colour per person, so the avatar does not change between loads. */
function toneFor(id: string): TeamAvatarTone {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length]
}

export function toTeamAdminRow(user: AdminUser): TeamAdminRow {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    initials: initialsOf(user.name),
    avatarTone: user.status === 'DISABLED' ? 'slate' : toneFor(user.id),
    roleId: API_ROLE[user.role],
    apiRole: user.role,
    status: user.status,
    lastActiveAt: user.last_active_at ?? null,
    invitedAt: user.invited_at ?? null,
  }
}

function toPermissionRows(roles: RolePermissions[]): TeamPermissionRow[] {
  const held = new Map<TeamRoleId, Set<string>>()
  for (const entry of roles) {
    if (!entry.role) continue
    const keys = (entry.permissions ?? [])
      .filter((p) => p.access === 'FULL' || p.access === 'VIEW')
      .map((p) => p.key ?? '')
    held.set(API_ROLE[entry.role], new Set(keys))
  }

  return PERMISSION_ROWS.map(({ id, full, view }) => {
    const level = (role: TeamRoleId): TeamPermissionLevel => {
      const keys = held.get(role)
      if (keys?.has(full)) return 'allowed'
      if (view && keys?.has(view)) return 'viewOnly'
      return 'none'
    }
    return {
      id,
      permissionKey: id,
      access: {
        superAdmin: level('superAdmin'),
        reviewer: level('reviewer'),
        editor: level('editor'),
        support: level('support'),
        analyst: level('analyst'),
      },
    }
  })
}

/** Active first, then invited, then disabled; by name within each. */
const STATUS_ORDER = { ACTIVE: 0, INVITED: 1, DISABLED: 2 } as const

/** `GET /team` and `GET /roles` (both need `team.view`). */
export async function getTeamDashboard(): Promise<TeamDashboardData> {
  const [team, roles] = await Promise.all([
    adminApi.get<{ data: AdminUser[] }>('/team'),
    adminApi.get<{ data: RolePermissions[] }>('/roles'),
  ])

  return {
    admins: team.data.data
      .map(toTeamAdminRow)
      .sort(
        (a, b) =>
          STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
          a.name.localeCompare(b.name),
      ),
    permissions: toPermissionRows(roles.data.data),
  }
}
