import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'

/** `onInvite` is passed only with `team.manage`. */
export function TeamHeader({ onInvite }: { onInvite?: () => void }) {
  const { t } = useTranslation()

  return (
    <PageHeader
      title={t('team.title')}
      description={t('team.description')}
      actions={
        onInvite ? (
          <Button
            type="button"
            className="h-9 rounded-full px-4 font-bold shadow-sm"
            onClick={onInvite}
          >
            <Plus data-icon="inline-start" aria-hidden="true" />
            {t('team.actions.inviteTeammate')}
          </Button>
        ) : null
      }
    />
  )
}
