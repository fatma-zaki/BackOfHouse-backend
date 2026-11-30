import { SETTINGS_LOCAL_ONLY } from '@/features/settings/mocks/settings-dashboard.mock'
import type {
  CategoryChipGroup,
  PointsRuleRow,
  SettingsDashboardData,
  TaxonomyKind,
  ToggleSettingRow,
} from '@/features/settings/types/settings.types'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

type EarningRule = AdminSchema<'EarningRule'>
type TaxonomyItem = AdminSchema<'TaxonomyItem'>
export type PlatformSettings = AdminSchema<'PlatformSettings'>

/** API earning rule key → the activity copy key in settings.pointsRules.activities. */
const ACTIVITY_KEY: Record<EarningRule['key'], string> = {
  EVENT_REGISTRATION: 'registerEvent',
  EVENT_ATTENDANCE: 'verifiedAttendance',
  VOLUNTEER_SHIFT: 'volunteerShift',
  PROFILE_COMPLETED: 'completeProfile',
  REFERRAL_ATTENDED: 'friendJoins',
}

/** The taxonomy lists the categories card edits, in display order. */
export const CATEGORY_KINDS: {
  kind: TaxonomyKind
  labelKey: string
  fixed: boolean
}[] = [
  { kind: 'opportunity_types', labelKey: 'listingTypes', fixed: true },
  { kind: 'crafts', labelKey: 'crafts', fixed: false },
  { kind: 'cities', labelKey: 'cities', fixed: false },
]

/**
 * Review & safety rows → platform settings fields. `review_every_opportunity` and
 * `verified_companies_skip_review` are fixed by the product rules (D9): shown, locked.
 */
export const SAFETY_FIELDS = {
  'review-new-listing': 'review_every_opportunity',
  'hide-contact': 'hide_contact_details_in_opportunities',
  'auto-flag-fees': 'auto_flag_fee_opportunities',
  'verified-skip-review': 'verified_companies_skip_review',
} as const satisfies Record<string, keyof PlatformSettings>

const LOCKED_SAFETY = new Set(['review-new-listing', 'verified-skip-review'])

export function toPointsRuleRow(rule: EarningRule): PointsRuleRow {
  return {
    id: rule.key,
    activityKey: ACTIVITY_KEY[rule.key],
    points: String(rule.points),
    limitNote: rule.limit_note ?? null,
    locked: rule.locked,
    enabled: rule.enabled,
  }
}

function toGroup(
  { kind, labelKey, fixed }: (typeof CATEGORY_KINDS)[number],
  items: TaxonomyItem[],
): CategoryChipGroup {
  return {
    id: kind,
    labelKey,
    fixed,
    items: items.map((item, index) => ({
      id: item.id,
      en: item.name.en ?? '',
      ar: item.name.ar ?? '',
      active: item.active ?? true,
      order: item.order ?? index,
    })),
  }
}

export function toSafetyRows(settings: PlatformSettings): ToggleSettingRow[] {
  return Object.entries(SAFETY_FIELDS).map(([id, field]) => ({
    id,
    enabled: Boolean(settings[field]),
    locked: LOCKED_SAFETY.has(id),
  }))
}

/**
 * Platform rules from the API: `GET /settings`, `GET /earning-rules` and the taxonomy
 * lists. General, notifications, legal and languages have no API yet and stay local.
 */
export async function getSettingsDashboard(): Promise<SettingsDashboardData> {
  const [settings, rules, ...lists] = await Promise.all([
    adminApi.get<{ data: PlatformSettings }>('/settings'),
    adminApi.get<{ data: EarningRule[] }>('/earning-rules'),
    ...CATEGORY_KINDS.map(({ kind }) =>
      adminApi.get<{ data: TaxonomyItem[] }>(`/taxonomy/${kind}`),
    ),
  ])

  return {
    platform: settings.data.data,
    pointsRules: rules.data.data.map(toPointsRuleRow),
    categoryGroups: CATEGORY_KINDS.map((entry, index) =>
      toGroup(entry, lists[index].data.data),
    ),
    reviewSafety: toSafetyRows(settings.data.data),
    general: { ...SETTINGS_LOCAL_ONLY.general },
    notifications: SETTINGS_LOCAL_ONLY.notifications.map((row) => ({ ...row })),
    legalDocs: SETTINGS_LOCAL_ONLY.legalDocs.map((row) => ({ ...row })),
    languages: { ...SETTINGS_LOCAL_ONLY.languages },
  }
}
