/**
 * Team roles and the UI permission matrix (Team & roles product matrix). It only
 * hides screens and buttons; the API enforces every permission server-side.
 */

export type Role = 'superAdmin' | 'reviewer' | 'editor' | 'support' | 'analyst'

export type Permission =
  | 'reviewListings'
  | 'verification'
  | 'moderation'
  | 'publishNews'
  | 'broadcasts'
  | 'adjustPoints'
  | 'support'
  | 'analytics'
  | 'export'
  | 'exportPersonalData'
  | 'suspendAccounts'
  | 'manageTeam'
  | 'importData'
  | 'featureCompanies'

/** `full` = can act · `view` = read-only. */
export type Access = 'full' | 'view'

export const ROLE_PERMISSIONS: Record<
  Role,
  Partial<Record<Permission, Access>>
> = {
  superAdmin: {
    reviewListings: 'full',
    verification: 'full',
    moderation: 'full',
    publishNews: 'full',
    broadcasts: 'full',
    adjustPoints: 'full',
    support: 'full',
    analytics: 'full',
    export: 'full',
    exportPersonalData: 'full',
    suspendAccounts: 'full',
    manageTeam: 'full',
    importData: 'full',
    featureCompanies: 'full',
  },
  reviewer: {
    reviewListings: 'full',
    verification: 'full',
    moderation: 'full',
    importData: 'full',
    support: 'view',
    analytics: 'view',
  },
  editor: {
    publishNews: 'full',
    broadcasts: 'full',
    analytics: 'view',
  },
  support: {
    reviewListings: 'view',
    moderation: 'view',
    adjustPoints: 'full',
    support: 'full',
    analytics: 'view',
  },
  analyst: {
    analytics: 'full',
    export: 'full',
  },
}

/** The signed-in staff member as the layout shows it (from `GET /me`). */
export type SessionUser = {
  id: string
  name: string
  email: string
  initials: string
}

/** API role (contracts/admin `AdminMe.role`) → the role key the UI uses. */
export const API_ROLE = {
  SUPER_ADMIN: 'superAdmin',
  REVIEWER: 'reviewer',
  EDITOR: 'editor',
  SUPPORT: 'support',
  ANALYST: 'analyst',
} as const satisfies Record<string, Role>

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts
  return letters.map((part) => part[0]?.toUpperCase() ?? '').join('') || '?'
}

export const ROLES: readonly Role[] = [
  'superAdmin',
  'reviewer',
  'editor',
  'support',
  'analyst',
]

/** Where each role lands after sign-in. */
export const ROLE_HOME: Record<Role, string> = {
  superAdmin: '/admin',
  reviewer: '/admin/my-queue',
  editor: '/admin/my-desk',
  support: '/admin/my-tickets',
  analyst: '/admin/home',
}

export function can(
  role: Role,
  permission: Permission,
  level: Access = 'view',
): boolean {
  const access = ROLE_PERMISSIONS[role][permission]
  return level === 'view' ? access !== undefined : access === 'full'
}

export function isRole(value: string | null | undefined): value is Role {
  return value != null && (ROLES as readonly string[]).includes(value)
}
