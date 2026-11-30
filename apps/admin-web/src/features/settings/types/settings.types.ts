import type { AdminSchema } from '@/lib/admin-api'

export type SettingsSectionId =
  | 'general'
  | 'pointsRules'
  | 'categoriesCities'
  | 'reviewSafety'
  | 'notifications'
  | 'legalPrivacy'
  | 'languages'

/** Sections that share the combined platform-rules layout (scroll anchors). */
export const PLATFORM_RULE_SECTIONS: readonly SettingsSectionId[] = [
  'pointsRules',
  'categoriesCities',
  'reviewSafety',
]

/** An earning rule (`GET /earning-rules`); `id` is the API key, e.g. EVENT_ATTENDANCE. */
export type PointsRuleRow = {
  id: string
  activityKey: string
  /** Stored as digits string so the points input matches the reference UX. */
  points: string
  /** The API's limit note, e.g. "once per event". */
  limitNote: string | null
  /** Locked rules can't be switched off or have points edited. */
  locked?: boolean
  enabled: boolean
}

/** Taxonomy lists the settings screen edits (`/taxonomy/{kind}`). */
export type TaxonomyKind = 'opportunity_types' | 'crafts' | 'cities'

/** A taxonomy item. No `id` yet: added here, created on save. */
export type TaxonomyChip = {
  id?: string
  en: string
  ar: string
  active: boolean
  order: number
}

export type CategoryChipGroup = {
  /** The taxonomy kind. */
  id: TaxonomyKind
  labelKey: string
  /** Fixed code lists can be renamed and reordered, not extended or switched off. */
  fixed: boolean
  items: TaxonomyChip[]
}

export type ToggleSettingRow = {
  id: string
  enabled: boolean
  /** Fixed by a product rule; shown but not changeable. */
  locked?: boolean
}

export type SettingsGeneral = {
  name: string
  email: string
  timezone: string
}

export type SettingsLanguages = {
  arabic: boolean
  defaultLanguage: 'english' | 'arabic'
}

export type LegalDocRow = {
  id: string
  updatedKey: string
}

export type SettingsDashboardData = {
  /** `GET /settings`, kept whole: `PUT /settings` takes the full object. */
  platform: AdminSchema<'PlatformSettings'>
  /** No API yet: kept in the browser only. */
  general: SettingsGeneral
  pointsRules: PointsRuleRow[]
  categoryGroups: CategoryChipGroup[]
  reviewSafety: ToggleSettingRow[]
  /** No API yet. */
  notifications: ToggleSettingRow[]
  /** No API yet. */
  legalDocs: LegalDocRow[]
  /** No API yet. */
  languages: SettingsLanguages
}

export function settingsSectionAnchor(section: SettingsSectionId): string {
  return `settings-${section}`
}
