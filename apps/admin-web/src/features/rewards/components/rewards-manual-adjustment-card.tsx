import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from '@/app/providers/session'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { rewardsKeys } from '@/features/rewards/query-keys'
import { AdjustPointsDialog } from '@/features/users/components/adjust-points-dialog'
import type { AdminSchema } from '@/lib/admin-api'
import { adminApi } from '@/lib/api-client'

type Member = { id: string; name: string; points: number | null; email: string }

/** `GET /users?q=` (users.view): members only; companies have no points. */
async function searchMembers(q: string): Promise<Member[]> {
  const { data } = await adminApi.get<{ data: AdminSchema<'UserAdminRow'>[] }>(
    '/users',
    {
      params: { q, page_size: 8 },
    },
  )
  return data.data
    .filter((row) => row.type !== 'COMPANY')
    .map((row) => ({
      id: row.id,
      name: row.full_name,
      points: row.points ?? null,
      email: row.email_masked ?? '',
    }))
}

/** Find a member, then adjust their points with a reason and a note. */
export function RewardsManualAdjustmentCard() {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const { role } = useSession()
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [member, setMember] = useState<Member | null>(null)

  // Search after a pause in typing.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300)
    return () => clearTimeout(timer)
  }, [text])

  const results = useQuery({
    queryKey: ['rewards', 'memberSearch', query],
    queryFn: () => searchMembers(query),
    enabled: query.length >= 2,
  })

  return (
    <Card className="min-w-0 shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-bold">
          {t('rewards.manualAdjustment.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 pt-0">
        <div className="space-y-1.5">
          <Label htmlFor="adjust-member-search">
            {t('rewards.manualAdjustment.memberLabel')}
          </Label>
          <Input
            id="adjust-member-search"
            value={text}
            placeholder={t('rewards.manualAdjustment.searchPlaceholder')}
            onChange={(event) => setText(event.target.value)}
          />
        </div>

        {query.length >= 2 ? (
          results.isPending ? (
            <p className="text-xs text-muted-foreground">
              {t('rewards.states.loading')}
            </p>
          ) : results.isError ? (
            <p className="text-xs text-destructive">
              {t('rewards.states.errorDescription')}
            </p>
          ) : results.data.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t('rewards.manualAdjustment.noMatches')}
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
              {results.data.map((row) => (
                <li
                  key={row.id}
                  className="flex items-center justify-between gap-2 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-bold text-foreground">
                      {row.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {row.points !== null
                        ? t('rewards.manualAdjustment.balance', {
                            points: row.points.toLocaleString(
                              i18n.resolvedLanguage,
                            ),
                          })
                        : row.email}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setMember(row)}
                  >
                    {t('rewards.manualAdjustment.adjust')}
                  </Button>
                </li>
              ))}
            </ul>
          )
        ) : (
          <p className="text-xs text-muted-foreground">
            {t('rewards.manualAdjustment.helper')}
          </p>
        )}
      </CardContent>

      {member ? (
        <AdjustPointsDialog
          open
          onOpenChange={(open) => {
            if (!open) setMember(null)
          }}
          userId={member.id}
          userName={member.name}
          addOnly={role === 'support'}
          onDone={() => {
            void queryClient.invalidateQueries({ queryKey: rewardsKeys.all })
          }}
        />
      ) : null}
    </Card>
  )
}
