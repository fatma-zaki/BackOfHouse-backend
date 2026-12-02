import type { ImportsDemoData } from '@/features/claims-imports/types/claims-imports.types'

/** DEMO — imports have no API yet (contracts/admin /imports, Phase 7). */
export const IMPORTS_DEMO: ImportsDemoData = {
  recentImports: [
    {
      id: 'riyadh-tech-summit',
      fileNameKey: 'riyadhTechSummit',
      statusId: 'processing',
      progressPercent: 64,
      detailKey: 'riyadhTechSummitDetail',
    },
    {
      id: 'venues-directory-aug',
      fileNameKey: 'venuesDirectoryAug',
      statusId: 'doneWithErrors',
      progressPercent: 100,
      detailKey: 'venuesDirectoryAugDetail',
      showErrorReportLink: true,
    },
    {
      id: 'jeddah-design-week',
      fileNameKey: 'jeddahDesignWeek',
      statusId: 'done',
      progressPercent: 100,
      detailKey: 'jeddahDesignWeekDetail',
    },
  ],
}
