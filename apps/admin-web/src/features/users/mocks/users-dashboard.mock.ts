import type {
  UserAvatarTone,
  UsersTabCounts,
  UserTypeId,
} from '@/features/users/types/users.types'

/** Demo row shape, used by the user detail demo data until that page uses the API. */
export type DemoUserRow = {
  id: string
  nameKey: string
  emailKey: string
  initials: string
  avatarTone: UserAvatarTone
  typeId: UserTypeId
  cityId: string
  points: number | null
  verified: boolean
  joinedKey: string
  lastActiveKey: string
  suspended?: boolean
  isStudent?: boolean
}

type DemoUsersDashboardData = {
  tabCounts: UsersTabCounts
  users: readonly DemoUserRow[]
}

/**
 * ---------------------------------------------------------------------------
 * DEMO / ILLUSTRATIVE DATA ONLY
 * ---------------------------------------------------------------------------
 * Local Users list scaffolding aligned to the product reference.
 * NOT production directory data and NOT backed by a real API.
 * ---------------------------------------------------------------------------
 */

export const USERS_MOCK_TAB_COUNTS: UsersTabCounts = {
  all: 18_420,
  individuals: 17_274,
  companies: 1_146,
  suspended: 23,
}

export const USERS_MOCK_ROWS: readonly DemoUserRow[] = [
  {
    id: 'reem-alharbi',
    nameKey: 'reemAlharbi',
    emailKey: 'reemEmail',
    initials: 'RA',
    avatarTone: 'violet',
    typeId: 'individual',
    cityId: 'riyadh',
    points: 2450,
    verified: true,
    joinedKey: 'mar2025',
    lastActiveKey: 'today',
    isStudent: true,
  },
  {
    id: 'faisal-alotaibi',
    nameKey: 'faisalAlotaibi',
    emailKey: 'faisalEmail',
    initials: 'FA',
    avatarTone: 'sky',
    typeId: 'individual',
    cityId: 'jeddah',
    points: 860,
    verified: false,
    joinedKey: 'feb2025',
    lastActiveKey: 'yesterday',
  },
  {
    id: 'saudi-events-group',
    nameKey: 'saudiEventsGroup',
    emailKey: 'saudiEventsEmail',
    initials: 'SE',
    avatarTone: 'mint',
    typeId: 'company',
    cityId: 'riyadh',
    points: null,
    verified: true,
    joinedKey: 'jan2025',
    lastActiveKey: 'd2',
  },
  {
    id: 'noura-alshehri',
    nameKey: 'nouraAlshehri',
    emailKey: 'nouraEmail',
    initials: 'NS',
    avatarTone: 'amber',
    typeId: 'student',
    cityId: 'riyadh',
    points: 1120,
    verified: false,
    joinedKey: 'sep2025',
    lastActiveKey: 'w1',
  },
  {
    id: 'omar-alghamdi',
    nameKey: 'omarAlghamdi',
    emailKey: 'omarEmail',
    initials: 'OG',
    avatarTone: 'violet',
    typeId: 'individual',
    cityId: 'dammam',
    points: 430,
    verified: true,
    joinedKey: 'aug2025',
    lastActiveKey: 'd3',
  },
  {
    id: 'layla-hassan',
    nameKey: 'laylaHassan',
    emailKey: 'laylaEmail',
    initials: 'LH',
    avatarTone: 'rose',
    typeId: 'student',
    cityId: 'jeddah',
    points: 780,
    verified: true,
    joinedKey: 'jul2025',
    lastActiveKey: 'd5',
  },
  {
    id: 'gulf-produce-co',
    nameKey: 'gulfProduceCo',
    emailKey: 'gulfProduceEmail',
    initials: 'GP',
    avatarTone: 'sky',
    typeId: 'company',
    cityId: 'dammam',
    points: null,
    verified: false,
    joinedKey: 'jun2025',
    lastActiveKey: 'w2',
  },
  {
    id: 'yousef-almalki',
    nameKey: 'yousefAlmalki',
    emailKey: 'yousefEmail',
    initials: 'YA',
    avatarTone: 'slate',
    typeId: 'individual',
    cityId: 'alUla',
    points: 150,
    verified: false,
    joinedKey: 'may2025',
    lastActiveKey: 'w3',
  },
  {
    id: 'hala-alfarsi',
    nameKey: 'halaAlfarsi',
    emailKey: 'halaEmail',
    initials: 'HF',
    avatarTone: 'mint',
    typeId: 'student',
    cityId: 'riyadh',
    points: 920,
    verified: true,
    joinedKey: 'apr2025',
    lastActiveKey: 'd7',
  },
  {
    id: 'red-sea-events',
    nameKey: 'redSeaEvents',
    emailKey: 'redSeaEmail',
    initials: 'RS',
    avatarTone: 'amber',
    typeId: 'company',
    cityId: 'jeddah',
    points: null,
    verified: true,
    joinedKey: 'dec2024',
    lastActiveKey: 'd1',
  },
  {
    id: 'khalid-suspended',
    nameKey: 'khalidSuspended',
    emailKey: 'khalidEmail',
    initials: 'KS',
    avatarTone: 'rose',
    typeId: 'individual',
    cityId: 'riyadh',
    points: 0,
    verified: false,
    joinedKey: 'mar2025',
    lastActiveKey: 'm1',
    suspended: true,
  },
  {
    id: 'sara-alzahrani',
    nameKey: 'saraAlzahrani',
    emailKey: 'saraEmail',
    initials: 'SZ',
    avatarTone: 'violet',
    typeId: 'individual',
    cityId: 'alUla',
    points: 1340,
    verified: true,
    joinedKey: 'feb2025',
    lastActiveKey: 'today',
  },
]

export const USERS_MOCK_DASHBOARD: DemoUsersDashboardData = {
  tabCounts: USERS_MOCK_TAB_COUNTS,
  users: USERS_MOCK_ROWS,
}
