import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useSession } from '@/app/providers/session'
import { CardSkeleton } from '@/components/shared/card-skeleton'
import { ErrorState } from '@/components/shared/error-state'
import { saveSettings } from '@/features/settings/api/save-settings'
import { SettingsCategoriesCitiesCard } from '@/features/settings/components/settings-categories-cities-card'
import { SettingsGeneralPanel } from '@/features/settings/components/settings-general-panel'
import { SettingsHeader } from '@/features/settings/components/settings-header'
import { SettingsLanguagesPanel } from '@/features/settings/components/settings-languages-panel'
import { SettingsLegalPrivacyPanel } from '@/features/settings/components/settings-legal-privacy-panel'
import { SettingsNotificationsPanel } from '@/features/settings/components/settings-notifications-panel'
import { SettingsPointsRulesCard } from '@/features/settings/components/settings-points-rules-card'
import { SettingsReviewSafetyCard } from '@/features/settings/components/settings-review-safety-card'
import { SettingsSidebarNav } from '@/features/settings/components/settings-sidebar-nav'
import { useSettingsDashboard } from '@/features/settings/hooks/use-settings-dashboard'
import { settingsKeys } from '@/features/settings/query-keys'
import type {
  SettingsDashboardData,
  SettingsSectionId,
} from '@/features/settings/types/settings.types'
import {
  PLATFORM_RULE_SECTIONS,
  settingsSectionAnchor,
} from '@/features/settings/types/settings.types'
import { apiErrorCode } from '@/lib/api-client'

function saveErrorKey(error: unknown): string {
  switch (apiErrorCode(error)) {
    case 'VALIDATION_FAILED':
      return 'settings.errors.invalid'
    case 'RULE_LOCKED':
      return 'settings.errors.ruleLocked'
    case 'FORBIDDEN':
      return 'settings.errors.forbidden'
    default:
      return 'settings.errors.generic'
  }
}

/** Sections with no API yet: shown, not saved. */
function LocalOnlyNotice({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-2">
      <p
        role="note"
        className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs font-medium text-foreground"
      >
        {t('settings.localOnly')}
      </p>
      {children}
    </div>
  )
}

export function SettingsDashboard() {
  const { t } = useTranslation()
  const { data, isPending, isError, refetch, dataUpdatedAt } =
    useSettingsDashboard()
  const [section, setSection] = useState<SettingsSectionId>('pointsRules')

  const go = (next: SettingsSectionId) => {
    setSection(next)
    if (PLATFORM_RULE_SECTIONS.includes(next)) {
      requestAnimationFrame(() => {
        document
          .getElementById(settingsSectionAnchor(next))
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    }
  }

  if (!isPending && isError) {
    return (
      <div className="flex flex-col gap-4">
        <SettingsHeader dirty={false} />
        <ErrorState
          title={t('settings.states.errorTitle')}
          description={t('settings.states.errorDescription')}
          onRetry={() => {
            void refetch()
          }}
        />
      </div>
    )
  }

  if (!data) {
    return (
      <div className="flex flex-col gap-4">
        <SettingsHeader dirty={false} />
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(12.5rem,13.75rem)_minmax(0,1fr)]">
          <SettingsSidebarNav section={section} onSectionChange={go} />
          <CardSkeleton lines={8} label={t('settings.states.loading')} />
        </div>
      </div>
    )
  }

  // Remount the editor when fresh data arrives, so the draft starts from it.
  return (
    <SettingsEditor
      key={dataUpdatedAt}
      data={data}
      section={section}
      onSectionChange={go}
    />
  )
}

function SettingsEditor({
  data,
  section,
  onSectionChange,
}: {
  data: SettingsDashboardData
  section: SettingsSectionId
  onSectionChange: (section: SettingsSectionId) => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const canManage = useSession().hasPermission('settings.manage')

  const [rules, setRules] = useState(data.pointsRules)
  const [groups, setGroups] = useState(data.categoryGroups)
  const [safety, setSafety] = useState(data.reviewSafety)
  const [general, setGeneral] = useState(data.general)
  const [notifications, setNotifications] = useState(data.notifications)
  const [languages, setLanguages] = useState(data.languages)

  const dirty =
    JSON.stringify(rules) !== JSON.stringify(data.pointsRules) ||
    JSON.stringify(groups) !== JSON.stringify(data.categoryGroups) ||
    JSON.stringify(safety) !== JSON.stringify(data.reviewSafety)

  const save = useMutation({
    mutationFn: () => saveSettings(data, { rules, groups, safety }),
    onSuccess: async () => {
      toast.success(t('settings.toasts.saved'))
      await queryClient.invalidateQueries({ queryKey: settingsKeys.all })
    },
    onError: async (error) => {
      toast.error(t(saveErrorKey(error)))
      // Some requests may have gone through: reload what the server has.
      await queryClient.invalidateQueries({ queryKey: settingsKeys.all })
    },
  })

  const showPlatformRules = PLATFORM_RULE_SECTIONS.includes(section)

  return (
    <div className="flex flex-col gap-4">
      <SettingsHeader
        dirty={dirty}
        saving={save.isPending}
        onSave={canManage ? () => save.mutate() : undefined}
      />

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(12.5rem,13.75rem)_minmax(0,1fr)]">
        <SettingsSidebarNav
          section={section}
          onSectionChange={onSectionChange}
        />

        <div className="flex min-w-0 flex-col gap-4">
          {showPlatformRules ? (
            <>
              <SettingsPointsRulesCard
                id={settingsSectionAnchor('pointsRules')}
                rows={rules}
                readOnly={!canManage}
                onPointsChange={(id, points) =>
                  setRules((current) =>
                    current.map((row) =>
                      row.id === id ? { ...row, points } : row,
                    ),
                  )
                }
                onToggle={(id, enabled) =>
                  setRules((current) =>
                    current.map((row) =>
                      row.id === id ? { ...row, enabled } : row,
                    ),
                  )
                }
              />

              <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
                <SettingsCategoriesCitiesCard
                  id={settingsSectionAnchor('categoriesCities')}
                  groups={groups}
                  readOnly={!canManage}
                  onGroupChange={(groupId, items) =>
                    setGroups((current) =>
                      current.map((group) =>
                        group.id === groupId ? { ...group, items } : group,
                      ),
                    )
                  }
                />
                <SettingsReviewSafetyCard
                  id={settingsSectionAnchor('reviewSafety')}
                  rows={safety}
                  readOnly={!canManage}
                  onToggle={(id, enabled) =>
                    setSafety((current) =>
                      current.map((row) =>
                        row.id === id ? { ...row, enabled } : row,
                      ),
                    )
                  }
                />
              </div>
            </>
          ) : null}

          {section === 'general' ? (
            <LocalOnlyNotice>
              <SettingsGeneralPanel value={general} onChange={setGeneral} />
            </LocalOnlyNotice>
          ) : null}

          {section === 'notifications' ? (
            <LocalOnlyNotice>
              <SettingsNotificationsPanel
                rows={notifications}
                onToggle={(id, enabled) =>
                  setNotifications((current) =>
                    current.map((row) =>
                      row.id === id ? { ...row, enabled } : row,
                    ),
                  )
                }
              />
            </LocalOnlyNotice>
          ) : null}

          {section === 'legalPrivacy' ? (
            <LocalOnlyNotice>
              <SettingsLegalPrivacyPanel docs={data.legalDocs} />
            </LocalOnlyNotice>
          ) : null}

          {section === 'languages' ? (
            <LocalOnlyNotice>
              <SettingsLanguagesPanel
                value={languages}
                onChange={setLanguages}
              />
            </LocalOnlyNotice>
          ) : null}
        </div>
      </div>
    </div>
  )
}
