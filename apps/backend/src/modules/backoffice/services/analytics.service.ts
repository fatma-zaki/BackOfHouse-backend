import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { CLOCK, Clock } from '../../../common/clock/clock';
import { Actor, StaffActor, staffHas } from '../../../common/context/actor';
import { ForbiddenError, NotFoundError } from '../../../common/errors';
import { riyadhDay } from '../../../common/time/riyadh';
import { parseInput } from '../../../common/validation/parse-input';
import { PrismaService } from '../../../platform/database';
import {
  BreakdownView,
  bucketOf,
  buckets,
  change,
  changeInPoints,
  DAY_MS,
  formatNumber,
  Granularity,
  kpi,
  KpiView,
  median,
  Period,
  rangeSchema,
  resolvePeriod,
  SeriesView,
  seriesSummary,
  topWithOther,
} from '../domain/metrics';

export const ANALYTICS_TABS = ['OVERVIEW', 'USERS', 'MARKETPLACE', 'EVENTS', 'REWARDS'] as const;
export type AnalyticsTab = (typeof ANALYTICS_TABS)[number];
export const SERIES_KEYS = ['active_users', 'signups', 'applications'] as const;
export const BREAKDOWN_KEYS = [
  'members_by_city',
  'applications_by_type',
  'event_attendance',
  'redemptions_by_reward',
] as const;

/** KPIs on each tab, in display order. */
const TAB_KPIS: Record<AnalyticsTab, readonly string[]> = {
  OVERVIEW: ['active_users', 'applications_per_listing', 'event_attendance', 'median_review_time'],
  USERS: ['active_users', 'new_users'],
  MARKETPLACE: ['applications', 'applications_per_listing', 'median_review_time'],
  EVENTS: ['events_held', 'event_attendance'],
  REWARDS: ['points_awarded', 'points_redeemed', 'redemptions', 'waiting_fulfillment'],
};

/** Review target behind the median review time (docs/admin 06). */
const REVIEW_TARGET_HOURS = 24;

const kpiSchema = rangeSchema.and(z.object({ tab: z.enum(ANALYTICS_TABS).default('OVERVIEW') }));
const seriesSchema = rangeSchema.and(z.object({ granularity: z.enum(['DAY', 'WEEK', 'MONTH']).default('WEEK') }));
const topSchema = rangeSchema.and(z.object({ limit: z.coerce.number().int().min(1).max(50).default(10) }));

export interface TopOpportunityStat {
  opportunityId: string;
  views: number;
  applications: number;
  /** Applications ÷ views, as a share (0–1); 0 without views. */
  conversion: number;
}

type Counted = { n: bigint | number | null };

/**
 * Analytics (contracts/admin /analytics/*, docs/admin 06 "Dashboard numbers"): computed on
 * request from the live tables. A period is Riyadh days, inclusive, 30 days by default,
 * compared with the previous period of the same length. "Active" = a day in
 * `user_activity_days` (any signed-in request).
 */
@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** GET /analytics/kpis. */
  async kpis(actor: Actor | undefined, input: unknown): Promise<{ period: Period; kpis: KpiView[] }> {
    this.require(actor);
    const query = parseInput(kpiSchema, input ?? {});
    const period = this.period(query);
    const prev = previousPeriod(period);
    const kpis: KpiView[] = [];
    for (const key of TAB_KPIS[query.tab]) kpis.push(await this.kpi(key, period, prev));
    return { period, kpis };
  }

  /** GET /analytics/series/{key}: one point per bucket, empty buckets as 0. */
  async series(actor: Actor | undefined, key: string, input: unknown): Promise<SeriesView> {
    this.require(actor);
    if (!(SERIES_KEYS as readonly string[]).includes(key)) throw new NotFoundError('Unknown series');
    const query = parseInput(seriesSchema, input ?? {});
    const period = this.period(query);
    const granularity = query.granularity as Granularity;
    const values = await this.bucketValues(key as (typeof SERIES_KEYS)[number], period, granularity);
    const points = buckets(period.from, period.to, granularity).map((t) => ({ t, v: values.get(t) ?? 0 }));
    const noun = { active_users: 'active members', signups: 'sign-ups', applications: 'applications' }[key] ?? key;
    return { key, granularity, points, summary: seriesSummary(points, granularity, noun) };
  }

  /** GET /analytics/breakdowns/{key}. */
  async breakdown(actor: Actor | undefined, key: string, input: unknown): Promise<BreakdownView> {
    this.require(actor);
    if (!(BREAKDOWN_KEYS as readonly string[]).includes(key)) throw new NotFoundError('Unknown breakdown');
    const period = this.period(parseInput(rangeSchema, input ?? {}));
    switch (key as (typeof BREAKDOWN_KEYS)[number]) {
      case 'members_by_city':
        return this.membersByCity(period);
      case 'applications_by_type':
        return this.applicationsByType(period);
      case 'event_attendance':
        return this.eventAttendance(period);
      case 'redemptions_by_reward':
        return this.redemptionsByReward(period);
    }
  }

  /** GET /analytics/top-opportunities: by applications in the period; views are lifetime. */
  async topOpportunities(actor: Actor | undefined, input: unknown): Promise<TopOpportunityStat[]> {
    this.require(actor);
    const query = parseInput(topSchema, input ?? {});
    const period = this.period(query);
    const rows = await this.prisma.$queryRaw<{ id: string; views: number; applications: bigint }[]>`
      SELECT o.id, o.views, count(a.id) AS applications
        FROM app.opportunities o
        JOIN app.applications a ON a.opportunity_id = o.id
       WHERE a.submitted_at >= ${period.start} AND a.submitted_at < ${period.end}
       GROUP BY o.id, o.views
       ORDER BY applications DESC, o.views DESC, o.id
       LIMIT ${query.limit}`;
    return rows.map((row) => {
      const applications = Number(row.applications);
      return {
        opportunityId: row.id,
        views: row.views,
        applications,
        conversion: row.views > 0 ? Math.round((applications / row.views) * 1000) / 1000 : 0,
      };
    });
  }

  // ---- KPIs ----

  private async kpi(key: string, period: Period, prev: Period): Promise<KpiView> {
    switch (key) {
      case 'active_users': {
        const [now, before] = await Promise.all([this.activeUsers(period), this.activeUsers(prev)]);
        return kpi(key, now, change(now, before));
      }
      case 'new_users': {
        const [now, before] = await Promise.all([
          this.prisma.user.count({ where: { createdAt: within(period) } }),
          this.prisma.user.count({ where: { createdAt: within(prev) } }),
        ]);
        return kpi(key, now, change(now, before));
      }
      case 'applications': {
        const [now, before] = await Promise.all([
          this.prisma.application.count({ where: { submittedAt: within(period) } }),
          this.prisma.application.count({ where: { submittedAt: within(prev) } }),
        ]);
        return kpi(key, now, change(now, before));
      }
      case 'applications_per_listing': {
        const [now, before] = await Promise.all([
          this.applicationsPerListing(period),
          this.applicationsPerListing(prev),
        ]);
        const value = round1(now ?? 0);
        return kpi(key, value, now === null ? null : changeInPoints(value, before === null ? null : round1(before)));
      }
      case 'event_attendance': {
        const [now, before] = await Promise.all([this.attendanceRate(period), this.attendanceRate(prev)]);
        const value = now === null ? 0 : Math.round(now * 100);
        return kpi(
          key,
          value,
          now === null ? null : changeInPoints(value, before === null ? null : Math.round(before * 100), 'pts'),
          now === null ? '—' : `${value}%`,
        );
      }
      case 'median_review_time': {
        const hours = await this.medianReviewHours(period);
        const value = hours === null ? 0 : round1(hours);
        return kpi(
          key,
          value,
          {
            value: REVIEW_TARGET_HOURS,
            display: `target < ${REVIEW_TARGET_HOURS} h`,
            tone: hours === null ? 'NEUTRAL' : hours <= REVIEW_TARGET_HOURS ? 'OK' : 'WARN',
          },
          hours === null ? '—' : `${formatNumber(value)} h`,
        );
      }
      case 'events_held': {
        const where = (p: Period) => ({
          endsAt: within(p),
          status: { in: ['PUBLISHED' as const, 'COMPLETED' as const] },
        });
        const [now, before] = await Promise.all([
          this.prisma.event.count({ where: where(period) }),
          this.prisma.event.count({ where: where(prev) }),
        ]);
        return kpi(key, now, change(now, before));
      }
      case 'points_awarded': {
        const [now, before] = await Promise.all([this.pointsAwarded(period), this.pointsAwarded(prev)]);
        return kpi(key, now, change(now, before));
      }
      case 'points_redeemed': {
        const [now, before] = await Promise.all([this.pointsRedeemed(period), this.pointsRedeemed(prev)]);
        return kpi(key, now, change(now, before));
      }
      case 'redemptions': {
        const [now, before] = await Promise.all([
          this.prisma.redemption.count({ where: { createdAt: within(period) } }),
          this.prisma.redemption.count({ where: { createdAt: within(prev) } }),
        ]);
        return kpi(key, now, change(now, before));
      }
      case 'waiting_fulfillment': {
        // Now, not in the period: what is waiting today, and how long the oldest has waited.
        const [count, oldest] = await Promise.all([
          this.prisma.redemption.count({ where: { status: 'PENDING_FULFILMENT' } }),
          this.prisma.redemption.findFirst({
            where: { status: 'PENDING_FULFILMENT' },
            orderBy: { createdAt: 'asc' },
            select: { createdAt: true },
          }),
        ]);
        const days = oldest ? Math.floor((this.clock.now().getTime() - oldest.createdAt.getTime()) / DAY_MS) : 0;
        return kpi(
          key,
          count,
          oldest
            ? { value: days, display: `oldest ${days} d`, tone: days > 7 ? 'BAD' : days > 3 ? 'WARN' : 'NEUTRAL' }
            : null,
        );
      }
      default:
        throw new Error(`Unknown KPI ${key}`);
    }
  }

  private async activeUsers(p: Period): Promise<number> {
    const [row] = await this.prisma.$queryRaw<Counted[]>`
      SELECT count(DISTINCT user_id) AS n FROM app.user_activity_days
       WHERE day >= ${p.from}::date AND day <= ${p.to}::date`;
    return Number(row?.n ?? 0);
  }

  /** Applications in the period ÷ listings live at some point in it; null with no live listing. */
  private async applicationsPerListing(p: Period): Promise<number | null> {
    const [applications, live] = await Promise.all([
      this.prisma.application.count({ where: { submittedAt: within(p) } }),
      this.prisma.opportunity.count({
        where: {
          publishedAt: { not: null, lt: p.end },
          OR: [{ closedAt: null }, { closedAt: { gte: p.start } }],
        },
      }),
    ]);
    return live === 0 ? null : applications / live;
  }

  /** Verified attendees ÷ registrations (not cancelled) for events that ended in the period. */
  private async attendanceRate(p: Period): Promise<number | null> {
    const where = {
      event: { endsAt: within(p) },
      status: { in: ['REGISTERED' as const, 'ATTENDED' as const, 'NO_SHOW' as const] },
    };
    const [registered, verified] = await Promise.all([
      this.prisma.eventRegistration.count({ where }),
      this.prisma.eventRegistration.count({ where: { ...where, status: 'ATTENDED' } }),
    ]);
    return registered === 0 ? null : verified / registered;
  }

  /** Median hours from submission to the first decision, for listings first decided in the period. */
  private async medianReviewHours(p: Period): Promise<number | null> {
    const rows = await this.prisma.$queryRaw<{ hours: number }[]>`
      SELECT EXTRACT(EPOCH FROM (r.first_at - o.submitted_at)) / 3600 AS hours
        FROM app.opportunities o
        JOIN (SELECT opportunity_id, min(created_at) AS first_at
                FROM app.opportunity_reviews WHERE NOT revision GROUP BY opportunity_id) r
          ON r.opportunity_id = o.id
       WHERE r.first_at >= ${p.start} AND r.first_at < ${p.end}
         AND o.submitted_at IS NOT NULL AND o.submitted_at <= r.first_at`;
    return median(rows.map((row) => Number(row.hours)));
  }

  private async pointsAwarded(p: Period): Promise<number> {
    const sum = await this.prisma.pointEntry.aggregate({
      where: { createdAt: within(p), amount: { gt: 0 }, type: { notIn: ['REVERSAL'] } },
      _sum: { amount: true },
    });
    return sum._sum.amount ?? 0;
  }

  private async pointsRedeemed(p: Period): Promise<number> {
    const sum = await this.prisma.pointEntry.aggregate({
      where: { createdAt: within(p), type: 'REWARD_REDEMPTION' },
      _sum: { amount: true },
    });
    return Math.abs(sum._sum.amount ?? 0);
  }

  // ---- Series ----

  private async bucketValues(
    key: (typeof SERIES_KEYS)[number],
    p: Period,
    granularity: Granularity,
  ): Promise<Map<string, number>> {
    type Row = { bucket: string; n: bigint };
    if (key === 'active_users') {
      // Distinct members per bucket (a member active on several days counts once).
      const all = await this.prisma.$queryRaw<{ user_id: string; day: string }[]>`
        SELECT user_id, to_char(day, 'YYYY-MM-DD') AS day FROM app.user_activity_days
         WHERE day >= ${p.from}::date AND day <= ${p.to}::date`;
      const sets = new Map<string, Set<string>>();
      for (const row of all) {
        const bucket = bucketOf(row.day, granularity);
        if (!sets.has(bucket)) sets.set(bucket, new Set());
        sets.get(bucket)?.add(row.user_id);
      }
      return new Map([...sets.entries()].map(([bucket, users]) => [bucket, users.size]));
    }
    const days =
      key === 'signups'
        ? await this.prisma.$queryRaw<Row[]>`
            SELECT to_char(created_at AT TIME ZONE 'Asia/Riyadh', 'YYYY-MM-DD') AS bucket, count(*) AS n
              FROM app.users WHERE created_at >= ${p.start} AND created_at < ${p.end} GROUP BY 1`
        : await this.prisma.$queryRaw<Row[]>`
            SELECT to_char(submitted_at AT TIME ZONE 'Asia/Riyadh', 'YYYY-MM-DD') AS bucket, count(*) AS n
              FROM app.applications WHERE submitted_at >= ${p.start} AND submitted_at < ${p.end} GROUP BY 1`;
    const out = new Map<string, number>();
    for (const row of days) {
      const bucket = bucketOf(row.bucket, granularity);
      out.set(bucket, (out.get(bucket) ?? 0) + Number(row.n));
    }
    return out;
  }

  // ---- Breakdowns ----

  /** Members active in the period by city (profile, or company for company accounts): top 4 + OTHER. */
  private async membersByCity(p: Period): Promise<BreakdownView> {
    const rows = await this.prisma.$queryRaw<{ city: string; n: bigint }[]>`
      SELECT coalesce(nullif(btrim(coalesce(pr.city, c.city)), ''), 'UNKNOWN') AS city, count(*) AS n
        FROM (SELECT DISTINCT user_id FROM app.user_activity_days
               WHERE day >= ${p.from}::date AND day <= ${p.to}::date) a
        LEFT JOIN app.profiles pr ON pr.user_id = a.user_id
        LEFT JOIN app.companies c ON c.account_user_id = a.user_id
       GROUP BY 1`;
    const items = topWithOther(mergeCase(rows.map((row) => ({ label: row.city, value: Number(row.n) }))), 4);
    const total = items.reduce((sum, item) => sum + item.value, 0);
    const lead = items[0];
    return {
      key: 'members_by_city',
      items,
      summary:
        total === 0
          ? 'No active members in this range.'
          : `${formatNumber(total)} active members; ${lead.label === 'UNKNOWN' ? 'most have no city' : `${lead.label} leads with ${Math.round((lead.value / total) * 100)}%`}.`,
    };
  }

  private async applicationsByType(p: Period): Promise<BreakdownView> {
    const rows = await this.prisma.$queryRaw<{ type: string; n: bigint }[]>`
      SELECT o.type::text AS type, count(*) AS n
        FROM app.applications a JOIN app.opportunities o ON o.id = a.opportunity_id
       WHERE a.submitted_at >= ${p.start} AND a.submitted_at < ${p.end}
       GROUP BY 1 ORDER BY 2 DESC, 1`;
    const items = rows.map((row) => ({ label: row.type, value: Number(row.n) }));
    const total = items.reduce((sum, item) => sum + item.value, 0);
    return {
      key: 'applications_by_type',
      items,
      summary: total === 0 ? 'No applications in this range.' : `${formatNumber(total)} applications in this range.`,
    };
  }

  /** Attendance rate (%) of events that ended in the period, largest first (at most 8). */
  private async eventAttendance(p: Period): Promise<BreakdownView> {
    const rows = await this.prisma.$queryRaw<{ title: string; registered: bigint; verified: bigint }[]>`
      SELECT e.title_en AS title,
             count(r.id) FILTER (WHERE r.status IN ('REGISTERED', 'ATTENDED', 'NO_SHOW')) AS registered,
             count(r.id) FILTER (WHERE r.status = 'ATTENDED') AS verified
        FROM app.events e LEFT JOIN app.event_registrations r ON r.event_id = e.id
       WHERE e.ends_at >= ${p.start} AND e.ends_at < ${p.end} AND e.status IN ('PUBLISHED', 'COMPLETED')
       GROUP BY e.id, e.title_en
      HAVING count(r.id) FILTER (WHERE r.status IN ('REGISTERED', 'ATTENDED', 'NO_SHOW')) > 0
       ORDER BY registered DESC, e.title_en
       LIMIT 8`;
    const items = rows.map((row) => ({
      label: row.title,
      value: Math.round((Number(row.verified) / Number(row.registered)) * 100),
    }));
    const registered = rows.reduce((sum, row) => sum + Number(row.registered), 0);
    const verified = rows.reduce((sum, row) => sum + Number(row.verified), 0);
    return {
      key: 'event_attendance',
      items,
      summary:
        registered === 0
          ? 'No events ended in this range.'
          : `${Math.round((verified / registered) * 100)}% of ${formatNumber(registered)} registrations were verified at the door.`,
    };
  }

  private async redemptionsByReward(p: Period): Promise<BreakdownView> {
    const rows = await this.prisma.$queryRaw<{ title: string; n: bigint }[]>`
      SELECT w.title_en AS title, count(*) AS n
        FROM app.redemptions r JOIN app.rewards w ON w.id = r.reward_id
       WHERE r.created_at >= ${p.start} AND r.created_at < ${p.end}
       GROUP BY w.id, w.title_en ORDER BY 2 DESC, 1`;
    const items = topWithOther(
      rows.map((row) => ({ label: row.title, value: Number(row.n) })),
      6,
    );
    const total = items.reduce((sum, item) => sum + item.value, 0);
    return {
      key: 'redemptions_by_reward',
      items,
      summary: total === 0 ? 'No redemptions in this range.' : `${formatNumber(total)} redemptions in this range.`,
    };
  }

  // ---- Helpers ----

  private period(query: { from?: string; to?: string }): Period {
    return resolvePeriod(query, riyadhDay(this.clock.now()));
  }

  private require(actor: Actor | undefined): StaffActor {
    if (!staffHas(actor, 'analytics.view')) throw new ForbiddenError();
    return actor;
  }
}

function within(p: { start: Date; end: Date }) {
  return { gte: p.start, lt: p.end };
}

function previousPeriod(p: Period): Period {
  const length = p.end.getTime() - p.start.getTime();
  return {
    from: riyadhDay(p.prevStart),
    to: riyadhDay(new Date(p.start.getTime() - 1)),
    start: p.prevStart,
    end: p.start,
    prevStart: new Date(p.prevStart.getTime() - length),
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Cities typed in different cases count as one ("riyadh", "Riyadh"); the most used spelling wins. */
function mergeCase(items: { label: string; value: number }[]): { label: string; value: number }[] {
  const groups = new Map<string, { label: string; value: number; best: number }>();
  for (const item of items) {
    const key = item.label.toLowerCase();
    const group = groups.get(key);
    if (!group) groups.set(key, { label: item.label, value: item.value, best: item.value });
    else {
      group.value += item.value;
      if (item.value > group.best) {
        group.best = item.value;
        group.label = item.label;
      }
    }
  }
  return [...groups.values()].map(({ label, value }) => ({ label, value }));
}
