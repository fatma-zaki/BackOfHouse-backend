import { Injectable } from '@nestjs/common';
import { RIYADH_OFFSET_MS } from '../../../common/time/riyadh';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../platform/database';
import type { Audience, AudienceRule } from '../domain/audience';

/** Notification types a broadcast is sent as (notifications catalog). */
export const BROADCAST_NOTIFICATION_TYPE = { announcement: 'broadcast.announcement', marketing: 'broadcast.marketing' };

/** Start of a Riyadh calendar day (`YYYY-MM-DD`) as an instant. */
function riyadhDayStart(day: string): Date {
  return new Date(Date.parse(`${day}T00:00:00Z`) - RIYADH_OFFSET_MS);
}

/** One rule as a filter on users. Cities match the profile's or the company's, any case. */
function ruleWhere(rule: AudienceRule): Prisma.UserWhereInput {
  switch (rule.field) {
    case 'CITY': {
      const anyCity: Prisma.UserWhereInput = {
        OR: rule.value.flatMap((city) => [
          { profile: { city: { equals: city, mode: 'insensitive' } } },
          { company: { city: { equals: city, mode: 'insensitive' } } },
        ]),
      };
      return rule.op === 'IS_NOT' ? { NOT: anyCity } : anyCity;
    }
    case 'ACCOUNT_TYPE':
      return rule.op === 'IS' ? { accountType: rule.value } : { accountType: { not: rule.value } };
    case 'INTERESTS': {
      const some: Prisma.UserWhereInput = { profile: { interests: { hasSome: rule.value } } };
      return rule.op === 'IS_NOT' ? { NOT: some } : some;
    }
    case 'IS_STUDENT':
      return rule.value
        ? { profileStatus: 'STUDENT' }
        : { OR: [{ profileStatus: null }, { profileStatus: { not: 'STUDENT' } }] };
    case 'VERIFIED':
      return rule.value
        ? { verificationRequest: { status: 'APPROVED' } }
        : { OR: [{ verificationRequest: null }, { verificationRequest: { status: { not: 'APPROVED' } } }] };
    case 'COMPANY_VERIFIED':
      return rule.value
        ? { company: { verifiedAt: { not: null } } }
        : { OR: [{ company: null }, { company: { verifiedAt: null } }] };
    case 'POINTS_GTE':
      // No balance row means 0 points.
      return rule.op === 'GTE'
        ? rule.value === 0
          ? {}
          : { pointBalance: { balance: { gte: rule.value } } }
        : { OR: [{ pointBalance: null }, { pointBalance: { balance: { lte: rule.value } } }] };
    case 'JOINED_AFTER':
      return rule.op === 'GTE'
        ? { createdAt: { gte: riyadhDayStart(rule.value) } }
        : { createdAt: { lt: new Date(riyadhDayStart(rule.value).getTime() + 86_400_000) } };
    case 'FOLLOWS_COMPANY': {
      const follows: Prisma.UserWhereInput = { companyFollows: { some: { companyId: { in: rule.value } } } };
      return rule.op === 'IS_NOT' ? { NOT: follows } : follows;
    }
  }
}

/**
 * Who a broadcast reaches: active members matching the rules (ALL = every rule, ANY = at
 * least one). A marketing broadcast skips members who turned `broadcast.marketing` off on
 * both push and email (their marketing opt-out).
 */
@Injectable()
export class AudienceService {
  constructor(private readonly prisma: PrismaService) {}

  async where(audience: Audience, marketing: boolean): Promise<Prisma.UserWhereInput> {
    const rules = (await this.withCityNames(audience.rules)).map(ruleWhere);
    const and: Prisma.UserWhereInput[] = [{ status: 'ACTIVE' }];
    if (rules.length > 0) and.push(audience.match === 'ALL' ? { AND: rules } : { OR: rules });
    if (marketing) {
      and.push({
        NOT: {
          AND: (['PUSH', 'EMAIL'] as const).map((channel) => ({
            notificationPreferences: {
              some: { notificationType: BROADCAST_NOTIFICATION_TYPE.marketing, channel, enabled: false },
            },
          })),
        },
      });
    }
    return { AND: and };
  }

  async count(audience: Audience, marketing: boolean): Promise<number> {
    return this.prisma.user.count({ where: await this.where(audience, marketing) });
  }

  /**
   * Profiles and companies store the city as typed, in either language. A city named in
   * the cities list also matches its other-language name (Riyadh ↔ الرياض).
   */
  private async withCityNames(rules: AudienceRule[]): Promise<AudienceRule[]> {
    const named = rules.flatMap((rule) => (rule.field === 'CITY' ? rule.value : []));
    if (named.length === 0) return rules;
    const lower = named.map((name) => name.toLowerCase());
    const cities = await this.prisma.location.findMany({
      where: {
        type: 'CITY',
        OR: [
          { nameEn: { in: named, mode: 'insensitive' } },
          { nameAr: { in: named } },
          { slug: { in: lower } },
        ],
      },
      select: { nameEn: true, nameAr: true, slug: true },
    });
    return rules.map((rule) => {
      if (rule.field !== 'CITY') return rule;
      const names = new Set(rule.value);
      for (const value of rule.value) {
        const match = cities.find(
          (c) => c.nameEn.toLowerCase() === value.toLowerCase() || c.nameAr === value || c.slug === value.toLowerCase(),
        );
        if (match) names.add(match.nameEn).add(match.nameAr);
      }
      return { ...rule, value: [...names] };
    });
  }

  async recipientIds(audience: Audience, marketing: boolean): Promise<string[]> {
    const rows = await this.prisma.user.findMany({
      where: await this.where(audience, marketing),
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    return rows.map((row) => row.id);
  }
}
