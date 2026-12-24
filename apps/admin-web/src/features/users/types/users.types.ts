import type { AdminSchema } from '@/lib/admin-api'

export type UsersTabId = 'all' | 'individuals' | 'companies' | 'suspended'

export const USERS_TAB_IDS: readonly UsersTabId[] = [
  'all',
  'individuals',
  'companies',
  'suspended',
] as const

export type UserTypeId = 'individual' | 'company' | 'student'

export type UserAvatarTone =
  'violet' | 'sky' | 'mint' | 'amber' | 'rose' | 'slate'

export type UserVerificationFilter = 'all' | 'verified' | 'notVerified'

export type UserStudentsFilter = 'all' | 'students' | 'nonStudents'

export type UserJoinedFilter = 'all' | 'last30' | 'last90' | 'lastYear'

/** A row of `GET /users`. */
export type UserRow = {
  id: string
  name: string
  /** Masked in the list, e.g. reem.h@… */
  email: string
  initials: string
  avatarTone: UserAvatarTone
  typeId: UserTypeId
  city: string | null
  points: number | null
  verified: boolean
  suspended: boolean
  joinedAt: string | null
  lastActiveAt: string | null
}

export type UsersTabCounts = Record<UsersTabId, number>

export type UsersDashboardData = {
  tabCounts: UsersTabCounts
  /** The current page. */
  users: readonly UserRow[]
  /** Rows matching the filters, across pages. */
  total: number
}

export type UserDetailTabId = 'points' | 'applications' | 'events'

export type UserPointsSourceTone =
  'success' | 'violet' | 'warning' | 'neutral' | 'info'

/** The API's allowed actions for the signed-in staff member on this user. */
export type UserAllowedAction =
  | 'ADJUST_POINTS'
  | 'RESET_PASSWORD'
  | 'REMOVE_VERIFICATION'
  | 'DATA_REQUEST'
  | 'SUSPEND'
  | 'UNSUSPEND'

/** `GET /users/{id}`, ready for the page. */
export type UserDetailProfile = {
  id: string
  name: string
  /** Only for roles with users.contact.view. */
  email: string | null
  phone: string | null
  university: string | null
  initials: string
  avatarTone: UserAvatarTone
  verified: boolean
  typeId: UserTypeId
  city: string | null
  suspended: boolean
  joinedAt: string | null
  lastActiveAt: string | null
  verifiedAt: string | null
  verifiedBy: string | null
}

export type UserDetailStats = {
  points: number
  applications: number
  eventsAttended: number
  reportsAgainst: number
}

/** What an individual wrote on their profile (bio, skills, experience). */
export type UserMemberProfile = AdminSchema<'UserAdminProfile'>
/** A company account's public page. */
export type UserCompanyProfile = AdminSchema<'UserAdminCompanyProfile'>

export type UserDetailData = {
  profile: UserDetailProfile
  memberProfile: UserMemberProfile | null
  companyProfile: UserCompanyProfile | null
  stats: UserDetailStats
  allowedActions: readonly UserAllowedAction[]
}
