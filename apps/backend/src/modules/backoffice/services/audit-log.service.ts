import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { Actor, StaffActor, staffHas } from '../../../common/context/actor';
import { ForbiddenError } from '../../../common/errors';
import { parseInput } from '../../../common/validation/parse-input';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../platform/database';
import { AUDIT_CATEGORIES, AUDIT_CATEGORY_ACTIONS, type AuditCategory } from '../domain/audit-categories';

const DAY_MS = 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const querySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    page_size: z.coerce.number().int().min(1).max(100).default(20),
    sort: z.enum(['at', '-at', 'occurred_at', '-occurred_at', 'created_at', '-created_at']).optional(),
    from: z.string().regex(DATE, 'must be a date (YYYY-MM-DD)').optional(),
    to: z.string().regex(DATE, 'must be a date (YYYY-MM-DD)').optional(),
    actor_id: z.string().uuid().optional(),
    action: z.string().trim().min(1).max(100).optional(),
    category: z.enum(AUDIT_CATEGORIES).optional(),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, { message: 'must not be after to', path: ['from'] });

/** contracts/admin `AuditEntry`. */
export interface AuditEntryView {
  id: string;
  at: Date;
  actor: { id?: string; name: string; role?: string; type: 'STAFF' | 'SYSTEM' };
  action: string;
  target: { type: string; id: string; label?: string } | null;
  details: string | null;
  ip: string | null;
  userAgent: string | null;
}

/** "status: PENDING → APPROVED; cost: 300 → 500" from `{ before, after }` scalars. */
export function summarizeChanges(changes: unknown): string | null {
  if (!changes || typeof changes !== 'object') return null;
  const { before, after } = changes as { before?: Record<string, unknown>; after?: Record<string, unknown> };
  const scalar = (v: unknown) => v === null || ['string', 'number', 'boolean'].includes(typeof v);
  const show = (v: unknown) => (v === null ? '—' : String(v));
  const parts: string[] = [];
  if (after && typeof after === 'object') {
    for (const [key, value] of Object.entries(after)) {
      if (!scalar(value)) continue;
      const old = before && typeof before === 'object' ? before[key] : undefined;
      if (old === undefined) parts.push(`${key}: ${show(value)}`);
      else if (scalar(old) && old !== value) parts.push(`${key}: ${show(old)} → ${show(value)}`);
    }
  }
  return parts.length ? parts.slice(0, 6).join('; ') : null;
}

/** A Prisma filter for actions that match one of the category's rules. */
function categoryWhere(category: AuditCategory): Prisma.AuditLogWhereInput {
  return {
    OR: AUDIT_CATEGORY_ACTIONS[category].map((rule) =>
      rule.endsWith('.') ? { action: { startsWith: rule } } : { action: rule },
    ),
  };
}

/**
 * The back office audit log (contracts/admin GET /audit-log, `audit.view`): what the Back of
 * House team and the system did, newest first. Members' own actions (sign-up, profile edits)
 * stay in `audit_logs` but are not listed here. Read-only: the table is append-only.
 */
@Injectable()
export class AuditLogService {
  constructor(private readonly prisma: PrismaService) {}

  async list(actor: Actor | undefined, input: unknown): Promise<{ items: AuditEntryView[]; total: number }> {
    this.requireStaff(actor, 'audit.view');
    const query = parseInput(querySchema, input);

    const and: Prisma.AuditLogWhereInput[] = [{ actorType: { in: ['STAFF', 'SYSTEM'] } }];
    if (query.from) and.push({ occurredAt: { gte: new Date(`${query.from}T00:00:00+03:00`) } });
    if (query.to) {
      and.push({ occurredAt: { lt: new Date(new Date(`${query.to}T00:00:00+03:00`).getTime() + DAY_MS) } });
    }
    if (query.actor_id) and.push({ actorType: 'STAFF', actorUserId: query.actor_id });
    if (query.action) {
      and.push({ OR: [{ action: query.action }, { action: { startsWith: `${query.action}.` } }] });
    }
    if (query.category) and.push(categoryWhere(query.category));
    const where: Prisma.AuditLogWhereInput = { AND: and };
    const direction = query.sort && !query.sort.startsWith('-') ? 'asc' : 'desc';

    const [items, total] = await Promise.all([
      this.find(where, direction, (query.page - 1) * query.page_size, query.page_size),
      this.prisma.auditLog.count({ where }),
    ]);
    return { items, total };
  }

  /** The latest staff and system entries (Overview activity). The caller checks permissions. */
  async recent(limit: number): Promise<AuditEntryView[]> {
    return this.find({ actorType: { in: ['STAFF', 'SYSTEM'] } }, 'desc', 0, limit);
  }

  private async find(
    where: Prisma.AuditLogWhereInput,
    direction: 'asc' | 'desc',
    skip: number,
    take: number,
  ): Promise<AuditEntryView[]> {
    const rows = await this.prisma.auditLog.findMany({
      where,
      orderBy: [{ occurredAt: direction }, { id: direction }],
      skip,
      take,
    });

    const staffIds = rows.filter((r) => r.actorType === 'STAFF' && r.actorUserId).map((r) => r.actorUserId!);
    const [staff, labels] = await Promise.all([
      this.prisma.staffAccount.findMany({
        where: { id: { in: [...new Set(staffIds)] } },
        select: { id: true, name: true, role: true },
      }),
      this.labels(rows),
    ]);
    const staffById = new Map(staff.map((s) => [s.id, s]));

    return rows.map((r) => {
      const member = r.actorUserId ? staffById.get(r.actorUserId) : undefined;
      return {
        id: r.id,
        at: r.occurredAt,
        actor:
          r.actorType === 'STAFF'
            ? {
                type: 'STAFF',
                id: r.actorUserId ?? undefined,
                name: member?.name ?? 'Former team member',
                role: member?.role ?? r.actorPlatformRoles[0],
              }
            : { type: 'SYSTEM', name: 'System' },
        action: r.action,
        target: {
          type: r.entityType,
          id: r.entityId,
          ...(labels.has(`${r.entityType}:${r.entityId}`)
            ? { label: labels.get(`${r.entityType}:${r.entityId}`) }
            : {}),
        },
        details: r.reason ?? summarizeChanges(r.changes),
        ip: r.ipAddress ?? null,
        userAgent: r.userAgent ?? null,
      };
    });
  }

  /** Display names for the targets on the page, keyed `entity_type:id`; unknown types get none. */
  private async labels(rows: { entityType: string; entityId: string }[]): Promise<Map<string, string>> {
    const ids = (...types: string[]) => [
      ...new Set(rows.filter((r) => types.includes(r.entityType)).map((r) => r.entityId)),
    ];
    const userIds = ids('user');
    const companyIds = ids('company');
    const [users, companies, opportunities, articles, events, rewards, staff, verifications] = await Promise.all([
      userIds.length
        ? this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, fullName: true } })
        : [],
      companyIds.length
        ? this.prisma.company.findMany({ where: { id: { in: companyIds } }, select: { id: true, name: true } })
        : [],
      this.byIds(ids('opportunity'), (id) =>
        this.prisma.opportunity.findMany({ where: { id: { in: id } }, select: { id: true, title: true } }),
      ),
      this.byIds(ids('article'), (id) =>
        this.prisma.article.findMany({ where: { id: { in: id } }, select: { id: true, headlineEn: true } }),
      ),
      this.byIds(ids('event'), (id) =>
        this.prisma.event.findMany({ where: { id: { in: id } }, select: { id: true, titleEn: true } }),
      ),
      this.byIds(ids('rewards', 'reward'), (id) =>
        this.prisma.reward.findMany({ where: { id: { in: id } }, select: { id: true, titleEn: true } }),
      ),
      this.byIds(ids('staff_account'), (id) =>
        this.prisma.staffAccount.findMany({ where: { id: { in: id } }, select: { id: true, name: true } }),
      ),
      this.byIds(ids('verification_request'), (id) =>
        this.prisma.verificationRequest.findMany({
          where: { id: { in: id } },
          select: { id: true, user: { select: { fullName: true } } },
        }),
      ),
    ]);
    const labels = new Map<string, string>();
    const put = (type: string, id: string, label: string | null | undefined) => {
      if (label) labels.set(`${type}:${id}`, label);
    };
    users.forEach((u) => put('user', u.id, u.fullName));
    companies.forEach((c) => put('company', c.id, c.name));
    opportunities.forEach((o) => put('opportunity', o.id, o.title));
    articles.forEach((a) => put('article', a.id, a.headlineEn));
    events.forEach((e) => put('event', e.id, e.titleEn));
    rewards.forEach((r) => {
      put('rewards', r.id, r.titleEn);
      put('reward', r.id, r.titleEn);
    });
    staff.forEach((s) => put('staff_account', s.id, s.name));
    verifications.forEach((v) => put('verification_request', v.id, v.user?.fullName));
    return labels;
  }

  private async byIds<T>(ids: string[], load: (ids: string[]) => Promise<T[]>): Promise<T[]> {
    return ids.length ? load(ids) : [];
  }

  private requireStaff(actor: Actor | undefined, permission: string): StaffActor {
    if (!staffHas(actor, permission)) throw new ForbiddenError();
    return actor;
  }
}
