import {
  SAFETY_FIELDS,
  type PlatformSettings,
} from '@/features/settings/api/get-settings-dashboard'
import type {
  CategoryChipGroup,
  PointsRuleRow,
  SettingsDashboardData,
  ToggleSettingRow,
} from '@/features/settings/types/settings.types'
import { adminApi } from '@/lib/api-client'

export type SettingsDraft = {
  rules: PointsRuleRow[]
  groups: CategoryChipGroup[]
  safety: ToggleSettingRow[]
}

const sameItems = (a: CategoryChipGroup, b: CategoryChipGroup) =>
  JSON.stringify(a.items) === JSON.stringify(b.items)

/**
 * Sends only what changed (all need `settings.manage`): each changed earning rule
 * (`PUT /earning-rules/{key}`), each changed list (`PUT /taxonomy/{kind}`, the whole
 * list), and the settings (`PUT /settings`, the whole object) when a toggle changed.
 */
export async function saveSettings(
  saved: SettingsDashboardData,
  draft: SettingsDraft,
): Promise<void> {
  const requests: Promise<unknown>[] = []

  for (const rule of draft.rules) {
    const before = saved.pointsRules.find((r) => r.id === rule.id)
    if (!before || rule.locked) continue
    if (before.points === rule.points && before.enabled === rule.enabled)
      continue
    requests.push(
      adminApi.put(`/earning-rules/${rule.id}`, {
        points: Number(rule.points || '0'),
        enabled: rule.enabled,
      }),
    )
  }

  for (const group of draft.groups) {
    const before = saved.categoryGroups.find((g) => g.id === group.id)
    if (!before || sameItems(before, group)) continue
    requests.push(
      adminApi.put(
        `/taxonomy/${group.id}`,
        group.items.map((item, index) => ({
          ...(item.id ? { id: item.id } : {}),
          name: { en: item.en, ar: item.ar },
          ...(group.fixed ? {} : { active: item.active }),
          order: index,
        })),
      ),
    )
  }

  const safetyChanged = draft.safety.some(
    (row) =>
      saved.reviewSafety.find((before) => before.id === row.id)?.enabled !==
      row.enabled,
  )
  if (safetyChanged) {
    const next: PlatformSettings = { ...saved.platform }
    for (const row of draft.safety) {
      if (row.locked) continue
      const field = SAFETY_FIELDS[row.id as keyof typeof SAFETY_FIELDS]
      if (field) Object.assign(next, { [field]: row.enabled })
    }
    requests.push(adminApi.put('/settings', next))
  }

  await Promise.all(requests)
}
