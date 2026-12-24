import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type {
  UserCompanyProfile,
  UserMemberProfile,
  UserTypeId,
} from '@/features/users/types/users.types'
import { useDateFormat } from '@/lib/format'

type UserDetailAboutProps = {
  typeId: UserTypeId
  member: UserMemberProfile | null
  company: UserCompanyProfile | null
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      {children}
    </div>
  )
}

function Chips({ items }: { items: readonly string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <Badge key={item} variant="secondary" className="font-medium">
          {item}
        </Badge>
      ))}
    </div>
  )
}

/** What the member shows on their profile, or the company's public page (GET /users/{id}). */
export function UserDetailAbout({ typeId, member, company }: UserDetailAboutProps) {
  const { t, i18n } = useTranslation()
  const format = useDateFormat()
  const ar = i18n.resolvedLanguage?.startsWith('ar') ?? false
  const isCompany = typeId === 'company'

  const body = isCompany ? (
    company ? (
      <>
        {company.specialization ? (
          <Section label={t('users.detail.about.specialization')}>
            <p className="text-sm text-foreground">{company.specialization}</p>
          </Section>
        ) : null}
        {company.description ? (
          <Section label={t('users.detail.about.description')}>
            <p className="text-sm whitespace-pre-line text-foreground">
              {company.description}
            </p>
          </Section>
        ) : null}
        {company.services.length > 0 ? (
          <Section label={t('users.detail.about.services')}>
            <Chips items={company.services} />
          </Section>
        ) : null}
        {company.industries.length > 0 ? (
          <Section label={t('users.detail.about.industries')}>
            <Chips items={company.industries} />
          </Section>
        ) : null}
        {company.website ? (
          <Section label={t('users.detail.about.website')}>
            <a
              href={company.website}
              target="_blank"
              rel="noopener noreferrer"
              dir="ltr"
              className="text-sm break-all text-primary underline-offset-4 hover:underline"
            >
              {company.website}
            </a>
          </Section>
        ) : null}
      </>
    ) : null
  ) : member ? (
    <>
      {member.headline ? (
        <Section label={t('users.detail.about.headline')}>
          <p className="text-sm font-bold text-foreground">{member.headline}</p>
        </Section>
      ) : null}
      {member.about ? (
        <Section label={t('users.detail.about.bio')}>
          <p className="text-sm whitespace-pre-line text-foreground">
            {member.about}
          </p>
        </Section>
      ) : null}
      <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
        {[
          {
            label: t('users.detail.about.field'),
            value: t(`users.detail.about.fields.${member.professional_field}`),
          },
          {
            label: t('users.detail.about.availability'),
            value: [
              t(`users.detail.about.availabilities.${member.availability}`),
              member.availability_note,
            ]
              .filter(Boolean)
              .join(' · '),
          },
          member.industry
            ? { label: t('users.detail.about.industry'), value: member.industry }
            : null,
          member.current_company
            ? {
                label: t('users.detail.about.currentCompany'),
                value: member.current_company,
              }
            : null,
        ]
          .filter((row): row is { label: string; value: string } => row !== null)
          .map((row) => (
            <div key={row.label} className="min-w-0">
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="font-medium text-foreground">{row.value}</dd>
            </div>
          ))}
      </dl>
      {member.interests.length > 0 ? (
        <Section label={t('users.detail.about.interests')}>
          <Chips
            items={member.interests.map((key) =>
              t(`broadcasts.audience.interests.${key}`, { defaultValue: key }),
            )}
          />
        </Section>
      ) : null}
      {member.skills.length > 0 ? (
        <Section label={t('users.detail.about.skills')}>
          <Chips
            items={member.skills.map((s) =>
              ar ? s.ar || s.en || '' : s.en || s.ar || '',
            )}
          />
        </Section>
      ) : null}
      {member.experience.length > 0 ? (
        <Section label={t('users.detail.about.experience')}>
          <ul className="space-y-2">
            {member.experience.map((e) => (
              <li
                key={`${e.role}-${e.company}-${e.start_date}`}
                className="text-sm"
              >
                <p className="font-bold text-foreground">
                  {e.role} · {e.company}
                </p>
                <p className="text-xs text-muted-foreground">
                  {format.monthYear(e.start_date)} –{' '}
                  {e.end_date
                    ? format.monthYear(e.end_date)
                    : t('users.detail.about.present')}
                </p>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {member.projects.length > 0 ? (
        <Section label={t('users.detail.about.projects')}>
          <ul className="space-y-2">
            {member.projects.map((p) => (
              <li key={`${p.year}-${p.title}`} className="text-sm">
                <p className="font-bold text-foreground">{p.title}</p>
                <p className="text-xs text-muted-foreground">
                  {[p.role, p.category, String(p.year)]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </>
  ) : null

  return (
    <Card className="min-w-0 gap-0 shadow-sm">
      <CardHeader className="px-4 pt-4 pb-2 sm:px-5">
        <CardTitle className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
          {t(
            isCompany
              ? 'users.detail.about.companyTitle'
              : 'users.detail.about.title',
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-4 pb-4 sm:px-5 sm:pb-5">
        {body ?? (
          <p className="text-sm text-muted-foreground">
            {t('users.detail.about.empty')}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
