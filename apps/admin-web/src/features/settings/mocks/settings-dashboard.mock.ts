import type { SettingsDashboardData } from '@/features/settings/types/settings.types'

/**
 * Settings sections with no API yet (general, notifications, legal, languages).
 * Shown so the screen is complete; changes to them are not saved.
 */
export const SETTINGS_LOCAL_ONLY: Pick<
  SettingsDashboardData,
  'general' | 'notifications' | 'legalDocs' | 'languages'
> = {
  general: {
    name: 'Back of House',
    email: 'support@backofhouse.sa',
    timezone: 'riyadh',
  },
  notifications: [
    { id: 'new-listing-submitted', enabled: true },
    { id: 'verification-request', enabled: true },
    { id: 'ticket-waiting', enabled: true },
    { id: 'weekly-summary', enabled: false },
  ],
  legalDocs: [
    { id: 'termsOfUse', updatedKey: 'updatedAug2026' },
    { id: 'privacyPolicy', updatedKey: 'updatedAug2026' },
    { id: 'communityGuidelines', updatedKey: 'updatedAug2026' },
  ],
  languages: {
    arabic: true,
    defaultLanguage: 'english',
  },
}
