import { Injectable } from '@nestjs/common';
import { ValidationFailedError } from '../../../common/errors';
import { RIYADH_OFFSET_MS } from '../../../common/time/riyadh';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../platform/database';
import { auditCategoryOf } from '../domain/audit-categories';
import { DAY_MS, KpiView } from '../domain/metrics';
import { ReportDataset } from '../domain/report-datasets';

export type Cell = string | number | null;
export type ExportRow = Record<string, Cell>;

/** An export is cut off here: narrow the range or the filters for more. */
export const MAX_EXPORT_ROWS = 100_000;

/** Filters each dataset understands (contracts/admin `ExportRequest.filters`). */
export const DATASET_FILTERS: Record<ReportDataset, readonly string[]> = {
  USERS: ['city', 'account_type', 'status'],
  COMPANIES: ['city', 'category', 'claimed'],
  OPPORTUNITIES: ['city', 'type', 'status'],
  APPLICATIONS: ['city', 'type', 'status'],
  SUPPLIER_REQUESTS: ['status'],
  EVENTS_ATTENDANCE: ['event_id', 'status'],
  POINTS_LEDGER: ['type'],
  VERIFICATION_DECISIONS: ['action'],
  MODERATION: ['status', 'target_type'],
  SUPPORT_TICKETS: ['status', 'category'],
  AUDIT_LOG: ['category'],
  OVERVIEW: [],
};

export interface DatasetQuery {
  dataset: ReportDataset;
  /** Riyadh days, inclusive; null = no bound. */
  from: string | null;
  to: string | null;
  filters: Record<string, unknown>;
}

/** `YYYY-MM-DD HH:mm` in Riyadh. */
export function riyadhTime(at: Date | null | undefined): string | null {
  if (!at) return null;
  return new Date(at.getTime() + RIYADH_OFFSET_MS).toISOString().slice(0, 16).replace('T', ' ');
}

const yesNo = (value: boolean) => (value ? 'yes' : 'no');
const hours = (from: Date | null | undefined, to: Date | null | undefined) =>
  from && to ? Math.round(((to.getTime() - from.getTime()) / 3_600_000) * 10) / 10 : null;

/**
 * The rows of each export dataset (docs/admin 06 "Export datasets"), every column filled;
 * the writer keeps only the columns asked for. Rows are those created in the period
 * (Riyadh days), oldest first.
 */
@Injectable()
export class ExportDatasetsService {
  constructor(private readonly prisma: PrismaService) {}

  /** 422 when a filter is not one the dataset understands. */
  checkFilters(dataset: ReportDataset, filters: Record<string, unknown>): void {
    const allowed = DATASET_FILTERS[dataset];
    const unknown = Object.keys(filters).filter((key) => !allowed.includes(key));
    if (unknown.length > 0) {
      throw new ValidationFailedError({
        'export.filters': [
          allowed.length > 0 ? `${dataset} filters are ${allowed.join(', ')}` : `${dataset} takes no filters`,
        ],
      });
    }
  }

  async rows(query: DatasetQuery, overview?: () => Promise<KpiView[]>): Promise<ExportRow[]> {
    const at = this.window(query);
    const f = (key: string) => {
      const value = query.filters[key];
      return value === undefined || value === null || value === '' ? undefined : String(value);
    };
    const city = (value: string | undefined) => (value ? { equals: value, mode: 'insensitive' as const } : undefined);
    const take = MAX_EXPORT_ROWS + 1;

    switch (query.dataset) {
      case 'USERS': {
        const users = await this.prisma.user.findMany({
          where: {
            createdAt: at,
            accountType: f('account_type') as Prisma.EnumAccountTypeFilter['equals'],
            status: f('status') as Prisma.EnumUserStatusFilter['equals'],
            ...(f('city')
              ? { OR: [{ profile: { city: city(f('city')) } }, { company: { city: city(f('city')) } }] }
              : {}),
          },
          include: {
            profile: { select: { city: true } },
            company: { select: { city: true } },
            pointBalance: { select: { balance: true } },
            verificationRequest: { select: { status: true } },
          },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          take,
        });
        return users.map((u) => ({
          id: u.id,
          full_name: u.fullName,
          account_type: u.accountType,
          city: u.profile?.city || u.company?.city || null,
          student: u.accountType === 'INDIVIDUAL' ? yesNo(u.profileStatus === 'STUDENT') : null,
          verified: yesNo(u.verificationRequest?.status === 'APPROVED'),
          points: u.pointBalance?.balance ?? 0,
          status: u.status,
          joined_at: riyadhTime(u.createdAt),
          last_active_at: riyadhTime(u.lastActiveAt),
          email: u.email,
          phone: u.phone,
        }));
      }
      case 'COMPANIES': {
        const claimed = f('claimed');
        const companies = await this.prisma.company.findMany({
          where: {
            createdAt: at,
            city: city(f('city')),
            companyType: f('category') as Prisma.EnumCompanyTypeFilter['equals'],
            ...(claimed === 'true'
              ? { accountUserId: { not: null } }
              : claimed === 'false'
                ? { accountUserId: null }
                : {}),
          },
          include: { accountUser: { select: { email: true } } },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          take,
        });
        const ids = companies.map((c) => c.id);
        const [live, applications, replied] = await Promise.all([
          this.prisma.opportunity.groupBy({
            by: ['companyId'],
            where: { companyId: { in: ids }, status: 'PUBLISHED' },
            _count: true,
          }),
          this.prisma.$queryRaw<{ company_id: string; n: bigint }[]>`
            SELECT o.company_id, count(*) AS n FROM app.applications a JOIN app.opportunities o ON o.id = a.opportunity_id
             WHERE o.company_id = ANY(${ids}::uuid[]) GROUP BY 1`,
          // Reply rate (docs/admin 06): applications whose status changed within 7 days.
          this.prisma.$queryRaw<{ company_id: string; n: bigint }[]>`
            SELECT o.company_id, count(*) AS n FROM app.applications a JOIN app.opportunities o ON o.id = a.opportunity_id
             WHERE o.company_id = ANY(${ids}::uuid[]) AND a.status <> 'SUBMITTED'
               AND a.status_changed_at <= a.submitted_at + interval '7 days' GROUP BY 1`,
        ]);
        const liveOf = new Map(live.map((r) => [r.companyId, r._count]));
        const appsOf = new Map(applications.map((r) => [r.company_id, Number(r.n)]));
        const repliedOf = new Map(replied.map((r) => [r.company_id, Number(r.n)]));
        return companies.map((c) => {
          const apps = appsOf.get(c.id) ?? 0;
          return {
            id: c.id,
            name: c.name,
            category: c.companyType,
            city: c.city || null,
            verified: yesNo(c.verifiedAt !== null),
            claimed: yesNo(c.accountUserId !== null),
            source: c.source,
            live_listings: liveOf.get(c.id) ?? 0,
            applications: apps,
            reply_rate: apps > 0 ? `${Math.round(((repliedOf.get(c.id) ?? 0) / apps) * 100)}%` : null,
            created_at: riyadhTime(c.createdAt),
            owner_email: c.accountUser?.email ?? null,
          };
        });
      }
      case 'OPPORTUNITIES': {
        const rows = await this.prisma.opportunity.findMany({
          where: {
            createdAt: at,
            city: city(f('city')),
            type: f('type') as Prisma.EnumOpportunityTypeFilter['equals'],
            status: f('status') as Prisma.EnumOpportunityStatusFilter['equals'],
          },
          include: {
            company: { select: { name: true } },
            reviews: { orderBy: { createdAt: 'desc' }, take: 1, select: { decision: true } },
            _count: { select: { applications: true } },
          },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          take,
        });
        return rows.map((o) => ({
          id: o.id,
          title: o.title,
          type: o.type,
          company: o.company.name,
          city: o.city || null,
          status: o.status,
          review_outcome: o.reviews[0]?.decision ?? null,
          submitted_at: riyadhTime(o.submittedAt),
          published_at: riyadhTime(o.publishedAt),
          closed_at: riyadhTime(o.closedAt),
          views: o.views,
          applications: o._count.applications,
        }));
      }
      case 'APPLICATIONS': {
        const rows = await this.prisma.application.findMany({
          where: {
            submittedAt: at,
            status: f('status') as Prisma.EnumApplicationStatusFilter['equals'],
            opportunity: {
              type: f('type') as Prisma.EnumOpportunityTypeFilter['equals'],
              city: city(f('city')),
            },
          },
          include: {
            applicantUser: { select: { fullName: true, email: true, phone: true } },
            opportunity: { select: { title: true, city: true, company: { select: { name: true } } } },
          },
          orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
          take,
        });
        return rows.map((a) => ({
          id: a.id,
          applicant: a.applicantUser.fullName,
          listing: a.opportunity.title,
          company: a.opportunity.company.name,
          status: a.status,
          applied_on: riyadhTime(a.submittedAt),
          city: a.opportunity.city || null,
          applicant_email: a.applicantUser.email,
          applicant_phone: a.applicantUser.phone,
        }));
      }
      case 'SUPPLIER_REQUESTS': {
        const rows = await this.prisma.opportunity.findMany({
          where: {
            createdAt: at,
            type: 'SUPPLIER_REQUEST',
            status: f('status') as Prisma.EnumOpportunityStatusFilter['equals'],
          },
          include: {
            company: { select: { name: true } },
            supplierResponses: { select: { status: true, responder: { select: { name: true } } } },
          },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          take,
        });
        return rows.map((o) => ({
          id: o.id,
          title: o.title,
          company: o.company.name,
          status: o.status,
          responses: o.supplierResponses.length,
          awarded_supplier: o.supplierResponses.find((r) => r.status === 'SELECTED')?.responder.name ?? null,
          published_at: riyadhTime(o.publishedAt),
          closes_at: riyadhTime(o.closesAt),
        }));
      }
      case 'EVENTS_ATTENDANCE': {
        const rows = await this.prisma.eventRegistration.findMany({
          where: {
            event: { startsAt: at, ...(f('event_id') ? { id: f('event_id') } : {}) },
            status: f('status') as Prisma.EnumEventRegistrationStatusFilter['equals'],
          },
          include: {
            event: { select: { titleEn: true, startsAt: true } },
            user: { select: { fullName: true, email: true } },
          },
          orderBy: [{ event: { startsAt: 'asc' } }, { registeredAt: 'asc' }, { id: 'asc' }],
          take,
        });
        return rows.map((r) => ({
          event: r.event.titleEn,
          starts_at: riyadhTime(r.event.startsAt),
          attendee: r.user.fullName,
          status: r.status,
          verified_at: riyadhTime(r.attendanceVerifiedAt),
          points_awarded: r.pointsAwarded,
          attendee_email: r.user.email,
        }));
      }
      case 'POINTS_LEDGER': {
        const rows = await this.prisma.pointEntry.findMany({
          where: { createdAt: at, type: f('type') as Prisma.EnumPointEntryTypeFilter['equals'] },
          include: { user: { select: { fullName: true } }, createdBy: { select: { name: true } } },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          take,
        });
        return rows.map((e) => ({
          id: e.id,
          member: e.user.fullName,
          type: e.type,
          amount: e.amount,
          title: e.title,
          reason: e.reason ?? null,
          admin: e.createdBy?.name ?? null,
          created_at: riyadhTime(e.createdAt),
        }));
      }
      case 'VERIFICATION_DECISIONS': {
        const rows = await this.prisma.verificationDecision.findMany({
          where: { decidedAt: at, action: f('action') as Prisma.EnumVerificationActionFilter['equals'] },
          include: {
            staff: { select: { name: true } },
            request: { select: { id: true, submittedAt: true, user: { select: { fullName: true } } } },
          },
          orderBy: [{ decidedAt: 'asc' }, { id: 'asc' }],
          take,
        });
        return rows.map((d) => ({
          request_id: d.request.id,
          member: d.request.user.fullName,
          decision: d.action,
          reviewer: d.staff.name,
          submitted_at: riyadhTime(d.request.submittedAt),
          decided_at: riyadhTime(d.decidedAt),
          hours_to_decide: hours(d.request.submittedAt, d.decidedAt),
        }));
      }
      case 'MODERATION': {
        const rows = await this.prisma.moderationCase.findMany({
          where: {
            createdAt: at,
            status: f('status') as Prisma.EnumModerationStatusFilter['equals'],
            targetType: f('target_type') as Prisma.EnumModerationTargetTypeFilter['equals'],
          },
          include: { reports: { select: { reason: true } } },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          take,
        });
        return rows.map((c) => ({
          id: c.id,
          target_type: c.targetType,
          target: c.targetTitle ?? c.targetId,
          source: c.source,
          reasons: [...new Set(c.reports.map((r) => r.reason))].join('; ') || null,
          status: c.resolution ? `${c.status} (${c.resolution})` : c.status,
          opened_at: riyadhTime(c.createdAt),
          resolved_at: riyadhTime(c.resolvedAt),
        }));
      }
      case 'SUPPORT_TICKETS': {
        const rows = await this.prisma.supportTicket.findMany({
          where: {
            createdAt: at,
            status: f('status') as Prisma.EnumSupportTicketStatusFilter['equals'],
            category: f('category') as Prisma.EnumSupportTicketCategoryFilter['equals'],
          },
          include: { assignee: { select: { name: true } }, requester: { select: { email: true } } },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          take,
        });
        return rows.map((t) => ({
          number: t.number,
          subject: t.subject,
          category: t.category,
          status: t.status,
          assignee: t.assignee?.name ?? null,
          opened_at: riyadhTime(t.createdAt),
          first_reply_hours: hours(t.createdAt, t.firstRepliedAt),
          rating: t.rating ?? null,
          requester_email: t.requester.email,
        }));
      }
      case 'AUDIT_LOG': {
        const category = f('category');
        const rows = await this.prisma.auditLog.findMany({
          where: { occurredAt: at, actorType: { not: 'USER' } },
          orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
          take,
        });
        const staffIds = [...new Set(rows.flatMap((r) => (r.actorUserId ? [r.actorUserId] : [])))];
        const names = new Map(
          (
            await this.prisma.staffAccount.findMany({
              where: { id: { in: staffIds } },
              select: { id: true, name: true },
            })
          ).map((s) => [s.id, s.name]),
        );
        return rows
          .filter((r) => !category || auditCategoryOf(r.action) === category)
          .map((r) => ({
            occurred_at: riyadhTime(r.occurredAt),
            actor: r.actorType === 'SYSTEM' ? 'System' : (names.get(r.actorUserId ?? '') ?? r.actorUserId),
            role: r.actorPlatformRoles.join(', ') || null,
            action: r.action,
            target: `${r.entityType}:${r.entityId}`,
            summary: r.reason ?? summarize(r.changes),
            ip_address: r.ipAddress ?? null,
          }));
      }
      case 'OVERVIEW': {
        const kpis = overview ? await overview() : [];
        return kpis.map((k) => ({ metric: k.key, value: k.display, change: k.delta?.display ?? null }));
      }
    }
  }

  private window(query: DatasetQuery): { gte?: Date; lt?: Date } | undefined {
    if (!query.from && !query.to) return undefined;
    return {
      ...(query.from ? { gte: new Date(`${query.from}T00:00:00+03:00`) } : {}),
      ...(query.to ? { lt: new Date(new Date(`${query.to}T00:00:00+03:00`).getTime() + DAY_MS) } : {}),
    };
  }
}

/** "status: PENDING → APPROVED" from `{ before, after }` scalars. */
function summarize(changes: Prisma.JsonValue): string | null {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) return null;
  const { before, after } = changes as { before?: Record<string, unknown>; after?: Record<string, unknown> };
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])];
  const parts = keys
    .map((key) => {
      const b = before?.[key];
      const a = after?.[key];
      const scalar = (v: unknown) =>
        v === null || ['string', 'number', 'boolean'].includes(typeof v) ? String(v) : null;
      if (scalar(b) === null && scalar(a) === null) return null;
      return b === undefined ? `${key}: ${scalar(a)}` : `${key}: ${scalar(b)} → ${scalar(a)}`;
    })
    .filter(Boolean);
  return parts.length > 0 ? parts.join('; ') : null;
}
