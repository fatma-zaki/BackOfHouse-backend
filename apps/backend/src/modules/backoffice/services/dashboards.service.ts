import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { CLOCK, Clock } from '../../../common/clock/clock';
import { Actor, StaffActor, staffHas } from '../../../common/context/actor';
import { ForbiddenError } from '../../../common/errors';
import { daysBefore, riyadhDay } from '../../../common/time/riyadh';
import { addWorkingDays } from '../../../common/time/working-days';
import { parseInput } from '../../../common/validation/parse-input';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../platform/database';
import { AuditEntryView, AuditLogService } from './audit-log.service';

const DAY_MS = 86_400_000;

export type Tone = 'OK' | 'WARN' | 'BAD' | 'NEUTRAL';
export type SlaState = 'OK' | 'DUE_SOON' | 'OVERDUE';

/** contracts/admin `Kpi`. */
export interface KpiView {
  key: string;
  value: number;
  display: string;
  delta: { value: number; display: string; tone: Tone } | null;
}

/** contracts/admin `Series`. */
export interface SeriesView {
  key: string;
  granularity: 'DAY' | 'WEEK' | 'MONTH';
  points: { t: string; v: number }[];
  summary: string;
}

/** contracts/admin `Breakdown`. `label` is a stable key the client words itself. */
export interface BreakdownView {
  key: string;
  items: { label: string; value: number }[];
  summary: string;
}

export type AttentionKey =
  'OPPORTUNITIES_PENDING' | 'VERIFICATION_PENDING' | 'REPORTS_OPEN' | 'SUPPORT_OPEN' | 'CLAIMS_OPEN';

export interface OverviewView {
  range: { from: string; to: string };
  kpis: KpiView[];
  dailySignups: SeriesView;
  attention: { key: AttentionKey; count: number; overdue: number; subtitle: string; route: string }[];
  funnel: BreakdownView;
  activity: { entry: AuditEntryView; tone: Tone }[];
}

export type QueueKind = 'OPPORTUNITY' | 'VERIFICATION' | 'REPORT' | 'CLAIM';
export const QUEUE_KINDS = ['ALL', 'OPPORTUNITY', 'VERIFICATION', 'REPORT', 'CLAIM'] as const;

/** contracts/admin `QueueItem`. */
export interface QueueItemView {
  kind: QueueKind;
  id: string;
  title: string;
  subtitle: string;
  dueAt: Date;
  slaState: SlaState;
  route: string;
}

export interface ReviewerHomeView {
  kpis: KpiView[];
  queue: QueueItemView[];
  counts: { all: number; opportunity: number; verification: number; report: number; claim: number };
  recentDecisions: { kind: QueueKind; title: string; subtitle: string; decision: string; at: Date }[];
}

export interface EditorDeskView {
  kpis: KpiView[];
  week: { date: string; items: { articleId: string; label: string; status: string }[] }[];
  mostRead: BreakdownView;
}

export interface SupportHomeStats {
  kpis: KpiView[];
  byTopic: BreakdownView;
}

export interface AnalystHomeView {
  range: { from: string; to: string };
  kpis: KpiView[];
  applicationsPerWeek: SeriesView;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const rangeSchema = z
  .object({
    from: z.string().regex(DAY, 'must be YYYY-MM-DD').optional(),
    to: z.string().regex(DAY, 'must be YYYY-MM-DD').optional(),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, { message: 'must not be after to', path: ['from'] })
  .refine((q) => !q.from || !q.to || Date.parse(q.to) - Date.parse(q.from) <= 366 * DAY_MS, {
    message: 'the range is at most a year',
    path: ['from'],
  });
const reviewerSchema = z.object({ kind: z.enum(QUEUE_KINDS).default('ALL') });

/** A listing waiting for review: a new submission or an update of a live one. */
const OPPORTUNITY_IN_REVIEW: Prisma.OpportunityWhereInput = {
  OR: [{ status: 'IN_REVIEW' }, { revisionStatus: 'IN_REVIEW' }],
};
/** Reports and claims have no stored deadline: two working days from opening. */
const UNTIMED_QUEUE_WORKING_DAYS = 2;
const QUEUE_LIMIT = 25;

/**
 * The admin dashboards (contracts/admin /overview and /my-work/*): read models over many
 * modules, computed on request. Days are Riyadh days; a range is inclusive and defaults to
 * the last 30 days. Labels in breakdowns are stable keys; the client words them.
 */
@Injectable()
export class DashboardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  // ---- GET /overview (dashboard.overview) ----

  async overview(actor: Actor | undefined, input: unknown): Promise<OverviewView> {
    this.require(actor, 'dashboard.overview');
    const range = this.range(input);
    const now = this.clock.now();
    const { start, end, prevStart } = range;
    const inRange = { gte: start, lt: end };
    const inPrev = { gte: prevStart, lt: start };

    const [
      users,
      usersNew,
      usersPrev,
      companies,
      verifiedCompanies,
      liveListings,
      publishedInRange,
      applications,
      applicationsPrev,
      supplierRequests,
      supplierRequestsPrev,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { createdAt: inRange } }),
      this.prisma.user.count({ where: { createdAt: inPrev } }),
      this.prisma.company.count(),
      this.prisma.company.count({ where: { verifiedAt: { not: null } } }),
      this.prisma.opportunity.count({ where: { status: 'PUBLISHED', type: { not: 'SUPPLIER_REQUEST' } } }),
      this.prisma.opportunity.count({ where: { type: { not: 'SUPPLIER_REQUEST' }, publishedAt: inRange } }),
      this.prisma.application.count({ where: { submittedAt: inRange } }),
      this.prisma.application.count({ where: { submittedAt: inPrev } }),
      this.prisma.opportunity.count({ where: { type: 'SUPPLIER_REQUEST', submittedAt: inRange } }),
      this.prisma.opportunity.count({ where: { type: 'SUPPLIER_REQUEST', submittedAt: inPrev } }),
    ]);

    const kpis: KpiView[] = [
      kpi('total_users', users, change(usersNew, usersPrev)),
      kpi('companies', companies, {
        value: verifiedCompanies,
        display: `${verifiedCompanies} verified`,
        tone: 'NEUTRAL',
      }),
      kpi('live_listings', liveListings, { value: publishedInRange, display: `+${publishedInRange}`, tone: 'NEUTRAL' }),
      kpi('applications', applications, change(applications, applicationsPrev)),
      kpi('supplier_requests', supplierRequests, change(supplierRequests, supplierRequestsPrev)),
    ];

    const signups = await this.dailyCounts('signups', start, end);
    const days = dayList(range.from, range.to);
    const points = days.map((t) => ({ t, v: signups.get(t) ?? 0 }));
    const total = points.reduce((sum, p) => sum + p.v, 0);
    const peak = points.reduce<{ t: string; v: number } | null>((best, p) => (!best || p.v > best.v ? p : best), null);

    const [attention, funnel, recent] = await Promise.all([
      this.attention(now),
      this.funnel(inRange),
      this.auditLog.recent(8),
    ]);

    return {
      range: { from: range.from, to: range.to },
      kpis,
      dailySignups: {
        key: 'daily_signups',
        granularity: 'DAY',
        points,
        summary:
          total === 0 || !peak
            ? 'No sign-ups in this range.'
            : `${total} sign-ups in this range; the busiest day was ${peak.t} with ${peak.v}.`,
      },
      attention,
      funnel,
      activity: recent.map((entry) => ({ entry, tone: toneOf(entry.action) })),
    };
  }

  // ---- GET /my-work/reviewer (opportunities.review) ----

  async reviewerHome(actor: Actor | undefined, input: unknown): Promise<ReviewerHomeView> {
    const staff = this.require(actor, 'opportunities.review');
    const { kind } = parseInput(reviewerSchema, input);
    const now = this.clock.now();
    const can = {
      OPPORTUNITY: staffHas(staff, 'opportunities.review'),
      VERIFICATION: staffHas(staff, 'verification.decide'),
      REPORT: staffHas(staff, 'moderation.act'),
      CLAIM: staffHas(staff, 'claims.decide'),
    };

    const [opportunities, verifications, reports, claims] = await Promise.all([
      can.OPPORTUNITY
        ? this.prisma.opportunity.findMany({
            where: OPPORTUNITY_IN_REVIEW,
            select: {
              id: true,
              title: true,
              type: true,
              submittedAt: true,
              reviewDueAt: true,
              revisionStatus: true,
              createdAt: true,
              company: { select: { name: true } },
            },
          })
        : [],
      can.VERIFICATION
        ? this.prisma.verificationRequest.findMany({
            where: { status: 'IN_REVIEW' },
            select: { id: true, submittedAt: true, dueAt: true, createdAt: true, user: { select: { fullName: true } } },
          })
        : [],
      can.REPORT
        ? this.prisma.moderationCase.findMany({
            where: { status: 'OPEN' },
            select: {
              id: true,
              targetType: true,
              targetTitle: true,
              createdAt: true,
              _count: { select: { reports: true } },
            },
          })
        : [],
      can.CLAIM
        ? this.prisma.pageClaim.findMany({
            where: { status: 'OPEN' },
            select: { id: true, createdAt: true, email: true, company: { select: { name: true } } },
          })
        : [],
    ]);

    const items: QueueItemView[] = [
      ...opportunities.map((o) => {
        const started = o.submittedAt ?? o.createdAt;
        const due = o.reviewDueAt ?? addWorkingDays(started, 1);
        return queueItem(
          'OPPORTUNITY',
          o.id,
          o.title || 'Untitled listing',
          `${o.company.name} · ${o.revisionStatus === 'IN_REVIEW' ? 'Update' : o.type}`,
          started,
          due,
          now,
          `/admin/listings?id=${o.id}`,
        );
      }),
      ...verifications.map((v) => {
        const started = v.submittedAt ?? v.createdAt;
        return queueItem(
          'VERIFICATION',
          v.id,
          v.user.fullName,
          'Identity verification',
          started,
          v.dueAt ?? addWorkingDays(started, 3),
          now,
          `/admin/verification?id=${v.id}`,
        );
      }),
      ...reports.map((r) =>
        queueItem(
          'REPORT',
          r.id,
          r.targetTitle || r.targetType,
          `${r._count.reports} report${r._count.reports === 1 ? '' : 's'} · ${r.targetType}`,
          r.createdAt,
          addWorkingDays(r.createdAt, UNTIMED_QUEUE_WORKING_DAYS),
          now,
          `/admin/moderation?case=${r.id}`,
        ),
      ),
      ...claims.map((c) =>
        queueItem(
          'CLAIM',
          c.id,
          c.company.name,
          `Page claim · ${c.email}`,
          c.createdAt,
          addWorkingDays(c.createdAt, UNTIMED_QUEUE_WORKING_DAYS),
          now,
          `/admin/claims-imports?claim=${c.id}`,
        ),
      ),
    ].sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime() || a.id.localeCompare(b.id));

    const counts = {
      all: items.length,
      opportunity: opportunities.length,
      verification: verifications.length,
      report: reports.length,
      claim: claims.length,
    };
    const overdue = items.filter((i) => i.slaState === 'OVERDUE').length;
    const dueSoon = items.filter((i) => i.slaState === 'DUE_SOON').length;
    const decisions = await this.recentDecisions(staff.staffId);
    const weekAgo = new Date(now.getTime() - 7 * DAY_MS);
    const decidedThisWeek = decisions.filter((d) => d.at >= weekAgo).length;

    return {
      kpis: [
        kpi('in_queue', items.length, null),
        kpi('overdue', overdue, null),
        kpi('due_soon', dueSoon, null),
        kpi('decided_7d', decidedThisWeek, null),
      ],
      queue: (kind === 'ALL' ? items : items.filter((i) => i.kind === kind)).slice(0, QUEUE_LIMIT),
      counts,
      recentDecisions: decisions.slice(0, 8),
    };
  }

  // ---- GET /my-work/editor (news.manage) ----

  async editorDesk(actor: Actor | undefined): Promise<EditorDeskView> {
    this.require(actor, 'news.manage');
    const now = this.clock.now();
    const today = riyadhDay(now);
    const weekStart = new Date(`${today}T00:00:00+03:00`);
    const weekEnd = new Date(weekStart.getTime() + 7 * DAY_MS);
    const monthAgo = new Date(now.getTime() - 30 * DAY_MS);

    const [drafts, scheduled, publishedMonth, readsMonth, week, top] = await Promise.all([
      this.prisma.article.count({ where: { status: 'DRAFT' } }),
      this.prisma.article.count({ where: { status: 'SCHEDULED' } }),
      this.prisma.article.count({ where: { status: 'PUBLISHED', publishedAt: { gte: monthAgo } } }),
      this.prisma.article.aggregate({
        where: { status: 'PUBLISHED', publishedAt: { gte: monthAgo } },
        _sum: { reads: true },
      }),
      this.prisma.article.findMany({
        where: {
          OR: [
            { status: 'SCHEDULED', scheduledAt: { gte: weekStart, lt: weekEnd } },
            { status: 'PUBLISHED', publishedAt: { gte: weekStart, lt: weekEnd } },
          ],
        },
        select: {
          id: true,
          slug: true,
          headlineEn: true,
          headlineAr: true,
          status: true,
          scheduledAt: true,
          publishedAt: true,
        },
        orderBy: [{ scheduledAt: 'asc' }, { publishedAt: 'asc' }],
      }),
      this.prisma.article.findMany({
        where: { status: 'PUBLISHED' },
        select: { id: true, slug: true, headlineEn: true, headlineAr: true, reads: true },
        orderBy: [{ reads: 'desc' }, { publishedAt: 'desc' }],
        take: 5,
      }),
    ]);

    const days = dayList(today, daysAfter(today, 6));
    const byDay = new Map(days.map((d) => [d, [] as EditorDeskView['week'][number]['items']]));
    for (const a of week) {
      const at = a.status === 'SCHEDULED' ? a.scheduledAt : a.publishedAt;
      if (!at) continue;
      byDay.get(riyadhDay(at))?.push({ articleId: a.id, label: articleLabel(a), status: a.status });
    }
    const reads = readsMonth._sum.reads ?? 0;
    return {
      kpis: [
        kpi('drafts', drafts, null),
        kpi('scheduled', scheduled, null),
        kpi('published_30d', publishedMonth, null),
        kpi('reads_30d', reads, null),
      ],
      week: days.map((date) => ({ date, items: byDay.get(date) ?? [] })),
      mostRead: {
        key: 'most_read',
        items: top.map((a) => ({ label: articleLabel(a), value: a.reads })),
        summary: top.length ? `${articleLabel(top[0]!)} is the most read article.` : 'Nothing published yet.',
      },
    };
  }

  // ---- GET /my-work/support (support.reply) ----

  async supportHome(actor: Actor | undefined): Promise<SupportHomeStats> {
    const staff = this.require(actor, 'support.reply');
    const now = this.clock.now();
    const live = { status: { in: ['OPEN', 'WAITING_ON_MEMBER'] } } satisfies Prisma.SupportTicketWhereInput;
    const weekAgo = new Date(now.getTime() - 7 * DAY_MS);
    const monthAgo = new Date(now.getTime() - 30 * DAY_MS);

    const [mine, shared, overdue, solvedWeek, ratings, topics] = await Promise.all([
      this.prisma.supportTicket.count({ where: { ...live, assigneeStaffId: staff.staffId } }),
      this.prisma.supportTicket.count({ where: { ...live, assigneeStaffId: null } }),
      this.prisma.supportTicket.count({
        where: { status: 'OPEN', firstRepliedAt: null, firstReplyDueAt: { lt: now } },
      }),
      this.prisma.supportTicket.count({ where: { assigneeStaffId: staff.staffId, solvedAt: { gte: weekAgo } } }),
      this.prisma.supportTicket.groupBy({
        by: ['rating'],
        where: { ratedAt: { gte: monthAgo }, rating: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.supportTicket.groupBy({ by: ['category'], where: live, _count: { _all: true } }),
    ]);

    const good = ratings.find((r) => r.rating === 'GOOD')?._count._all ?? 0;
    const rated = ratings.reduce((sum, r) => sum + r._count._all, 0);
    const satisfaction = rated === 0 ? 0 : Math.round((good / rated) * 100);
    const items = topics
      .map((t) => ({ label: t.category as string, value: t._count._all }))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
    return {
      kpis: [
        kpi('mine', mine, null),
        kpi('shared', shared, null),
        kpi('overdue', overdue, null),
        kpi('solved_7d', solvedWeek, null),
        {
          key: 'satisfaction_30d',
          value: satisfaction,
          display: rated === 0 ? '—' : `${satisfaction}%`,
          delta: { value: rated, display: `${rated} rated`, tone: 'NEUTRAL' },
        },
      ],
      byTopic: {
        key: 'by_topic',
        items,
        summary: items.length ? `Most open tickets are about ${items[0]!.label}.` : 'No open tickets.',
      },
    };
  }

  // ---- GET /my-work/analyst (analytics.view) ----

  async analystHome(actor: Actor | undefined, input: unknown): Promise<AnalystHomeView> {
    this.require(actor, 'analytics.view');
    const range = this.range(input);
    const inRange = { gte: range.start, lt: range.end };
    const inPrev = { gte: range.prevStart, lt: range.start };
    const [users, usersPrev, applications, applicationsPrev, attended, attendedPrev, tickets, ticketsPrev] =
      await Promise.all([
        this.prisma.user.count({ where: { createdAt: inRange } }),
        this.prisma.user.count({ where: { createdAt: inPrev } }),
        this.prisma.application.count({ where: { submittedAt: inRange } }),
        this.prisma.application.count({ where: { submittedAt: inPrev } }),
        this.prisma.eventRegistration.count({ where: { status: 'ATTENDED', attendanceVerifiedAt: inRange } }),
        this.prisma.eventRegistration.count({ where: { status: 'ATTENDED', attendanceVerifiedAt: inPrev } }),
        this.prisma.supportTicket.count({ where: { createdAt: inRange } }),
        this.prisma.supportTicket.count({ where: { createdAt: inPrev } }),
      ]);

    const daily = await this.dailyCounts('applications', range.start, range.end);
    const weeks = new Map<string, number>();
    for (const day of dayList(range.from, range.to)) {
      const week = weekStartOf(day);
      weeks.set(week, (weeks.get(week) ?? 0) + (daily.get(day) ?? 0));
    }
    const points = [...weeks.entries()].map(([t, v]) => ({ t, v }));
    return {
      range: { from: range.from, to: range.to },
      kpis: [
        kpi('new_users', users, change(users, usersPrev)),
        kpi('applications', applications, change(applications, applicationsPrev)),
        kpi('events_attended', attended, change(attended, attendedPrev)),
        kpi('support_tickets', tickets, change(tickets, ticketsPrev, true)),
      ],
      applicationsPerWeek: {
        key: 'applications_per_week',
        granularity: 'WEEK',
        points,
        summary: `${applications} applications in this range, ${points.length} week${points.length === 1 ? '' : 's'}.`,
      },
    };
  }

  // ---- Helpers ----

  private async attention(now: Date): Promise<OverviewView['attention']> {
    const [listings, listingsLate, verifications, verificationsLate, reports, tickets, ticketsLate, claims] =
      await Promise.all([
        this.prisma.opportunity.count({ where: OPPORTUNITY_IN_REVIEW }),
        this.prisma.opportunity.count({ where: { AND: [OPPORTUNITY_IN_REVIEW, { reviewDueAt: { lt: now } }] } }),
        this.prisma.verificationRequest.count({ where: { status: 'IN_REVIEW' } }),
        this.prisma.verificationRequest.count({ where: { status: 'IN_REVIEW', dueAt: { lt: now } } }),
        this.prisma.moderationCase.count({ where: { status: 'OPEN' } }),
        this.prisma.supportTicket.count({ where: { status: 'OPEN' } }),
        this.prisma.supportTicket.count({
          where: { status: 'OPEN', firstRepliedAt: null, firstReplyDueAt: { lt: now } },
        }),
        this.prisma.pageClaim.count({ where: { status: 'OPEN' } }),
      ]);
    const item = (key: AttentionKey, count: number, overdue: number, route: string) => ({
      key,
      count,
      overdue,
      subtitle: overdue > 0 ? `${overdue} overdue` : count > 0 ? 'On time' : 'Nothing waiting',
      route,
    });
    return [
      item('OPPORTUNITIES_PENDING', listings, listingsLate, '/admin/listings'),
      item('VERIFICATION_PENDING', verifications, verificationsLate, '/admin/verification'),
      item('REPORTS_OPEN', reports, 0, '/admin/moderation'),
      item('SUPPORT_OPEN', tickets, ticketsLate, '/admin/support'),
      item('CLAIMS_OPEN', claims, 0, '/admin/claims-imports'),
    ];
  }

  /** Listing views, then how far the range's applications got. */
  private async funnel(inRange: { gte: Date; lt: Date }): Promise<BreakdownView> {
    const [views, byStatus] = await Promise.all([
      this.prisma.opportunity.aggregate({
        where: { type: { not: 'SUPPLIER_REQUEST' }, publishedAt: inRange },
        _sum: { views: true },
      }),
      this.prisma.application.groupBy({ by: ['status'], where: { submittedAt: inRange }, _count: { _all: true } }),
    ]);
    const count = (...statuses: string[]) =>
      byStatus.filter((s) => statuses.includes(s.status)).reduce((sum, s) => sum + s._count._all, 0);
    const submitted = count('SUBMITTED', 'REVIEWED', 'SHORTLISTED', 'CONTACT', 'ACCEPTED', 'REJECTED', 'WITHDRAWN');
    const reviewed = count('REVIEWED', 'SHORTLISTED', 'CONTACT', 'ACCEPTED', 'REJECTED');
    const shortlisted = count('SHORTLISTED', 'CONTACT', 'ACCEPTED');
    const accepted = count('ACCEPTED');
    const listingViews = views._sum.views ?? 0;
    return {
      key: 'applications_funnel',
      items: [
        { label: 'LISTING_VIEWS', value: listingViews },
        { label: 'SUBMITTED', value: submitted },
        { label: 'REVIEWED', value: reviewed },
        { label: 'SHORTLISTED', value: shortlisted },
        { label: 'ACCEPTED', value: accepted },
      ],
      summary:
        submitted === 0
          ? 'No applications in this range.'
          : `${Math.round((accepted / submitted) * 100)}% of ${submitted} applications were accepted.`,
    };
  }

  /** The staff member's latest decisions across the review queues. */
  private async recentDecisions(staffId: string): Promise<ReviewerHomeView['recentDecisions']> {
    const take = 10;
    const [reviews, verifications, cases, claims] = await Promise.all([
      this.prisma.opportunityReview.findMany({
        where: { staffId },
        select: {
          decision: true,
          createdAt: true,
          opportunity: { select: { title: true, company: { select: { name: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        take,
      }),
      this.prisma.verificationDecision.findMany({
        where: { staffId },
        select: { action: true, decidedAt: true, request: { select: { user: { select: { fullName: true } } } } },
        orderBy: { decidedAt: 'desc' },
        take,
      }),
      this.prisma.moderationCase.findMany({
        where: { resolvedByStaffId: staffId, resolvedAt: { not: null } },
        select: { targetType: true, targetTitle: true, status: true, resolution: true, resolvedAt: true },
        orderBy: { resolvedAt: 'desc' },
        take,
      }),
      this.prisma.pageClaim.findMany({
        where: { decidedByStaffId: staffId, decidedAt: { not: null } },
        select: { status: true, decidedAt: true, company: { select: { name: true } } },
        orderBy: { decidedAt: 'desc' },
        take,
      }),
    ]);
    return [
      ...reviews.map((r) => ({
        kind: 'OPPORTUNITY' as const,
        title: r.opportunity.title || 'Untitled listing',
        subtitle: r.opportunity.company.name,
        decision: r.decision as string,
        at: r.createdAt,
      })),
      ...verifications.map((v) => ({
        kind: 'VERIFICATION' as const,
        title: v.request.user.fullName,
        subtitle: 'Identity verification',
        decision: v.action as string,
        at: v.decidedAt,
      })),
      ...cases.map((c) => ({
        kind: 'REPORT' as const,
        title: c.targetTitle || c.targetType,
        subtitle: c.targetType,
        decision: (c.resolution ?? c.status) as string,
        at: c.resolvedAt!,
      })),
      ...claims.map((c) => ({
        kind: 'CLAIM' as const,
        title: c.company.name,
        subtitle: 'Page claim',
        decision: c.status as string,
        at: c.decidedAt!,
      })),
    ].sort((a, b) => b.at.getTime() - a.at.getTime());
  }

  /** Sign-ups or submitted applications per Riyadh day, `YYYY-MM-DD` → count. */
  private async dailyCounts(what: 'signups' | 'applications', start: Date, end: Date): Promise<Map<string, number>> {
    type Row = { day: string; n: bigint };
    const rows =
      what === 'signups'
        ? await this.prisma.$queryRaw<Row[]>`
            SELECT to_char(created_at AT TIME ZONE 'Asia/Riyadh', 'YYYY-MM-DD') AS day, count(*) AS n
              FROM app.users WHERE created_at >= ${start} AND created_at < ${end} GROUP BY 1`
        : await this.prisma.$queryRaw<Row[]>`
            SELECT to_char(submitted_at AT TIME ZONE 'Asia/Riyadh', 'YYYY-MM-DD') AS day, count(*) AS n
              FROM app.applications WHERE submitted_at >= ${start} AND submitted_at < ${end} GROUP BY 1`;
    return new Map(rows.map((r) => [r.day, Number(r.n)]));
  }

  private range(input: unknown) {
    const query = parseInput(rangeSchema, input ?? {});
    const today = riyadhDay(this.clock.now());
    const to = query.to ?? (query.from && query.from > today ? query.from : today);
    const from = query.from ?? daysBefore(to, 29);
    const start = new Date(`${from}T00:00:00+03:00`);
    const end = new Date(new Date(`${to}T00:00:00+03:00`).getTime() + DAY_MS);
    const prevStart = new Date(start.getTime() - (end.getTime() - start.getTime()));
    return { from, to, start, end, prevStart };
  }

  private require(actor: Actor | undefined, permission: string): StaffActor {
    if (!staffHas(actor, permission)) throw new ForbiddenError();
    return actor;
  }
}

function kpi(key: string, value: number, delta: KpiView['delta']): KpiView {
  return { key, value, display: String(value), delta };
}

/** Change against the previous period of the same length, in percent. */
function change(current: number, previous: number, lowerIsBetter = false): KpiView['delta'] {
  if (previous === 0) {
    return { value: current === 0 ? 0 : 100, display: current === 0 ? '0%' : 'new', tone: 'NEUTRAL' };
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  const better = lowerIsBetter ? pct < 0 : pct > 0;
  const tone: Tone = pct === 0 ? 'NEUTRAL' : better ? 'OK' : 'WARN';
  return { value: pct, display: `${pct > 0 ? '+' : ''}${pct}%`, tone };
}

/** OVERDUE past the deadline; DUE_SOON in the last sixth of the window. */
function queueItem(
  kind: QueueKind,
  id: string,
  title: string,
  subtitle: string,
  started: Date,
  dueAt: Date,
  now: Date,
  route: string,
): QueueItemView {
  const left = dueAt.getTime() - now.getTime();
  const slaState: SlaState =
    left < 0 ? 'OVERDUE' : left <= (dueAt.getTime() - started.getTime()) / 6 ? 'DUE_SOON' : 'OK';
  return { kind, id, title, subtitle, dueAt, slaState, route };
}

function toneOf(action: string): Tone {
  if (/(reject|remove|suspend|delete|revoke|cancel|ban)/.test(action)) return 'BAD';
  if (/(approve|verify|publish|solve|fulfil|activate|restore)/.test(action)) return 'OK';
  if (/(request_info|warn|close|unpublish)/.test(action)) return 'WARN';
  return 'NEUTRAL';
}

function articleLabel(a: { slug: string; headlineEn: string | null; headlineAr: string | null }): string {
  return a.headlineEn || a.headlineAr || a.slug;
}

function daysAfter(day: string, days: number): string {
  return daysBefore(day, -days);
}

/** Every Riyadh day from `from` to `to`, inclusive. */
function dayList(from: string, to: string): string[] {
  const days: string[] = [];
  for (let d = from; d <= to; d = daysAfter(d, 1)) days.push(d);
  return days;
}

/** The Sunday that starts `day`'s Saudi week. */
function weekStartOf(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return daysBefore(day, weekday);
}
