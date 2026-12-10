import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { CLOCK, Clock } from '../../../common/clock/clock';
import { Actor, StaffActor, staffHas } from '../../../common/context/actor';
import { ForbiddenError, NotFoundError } from '../../../common/errors';
import { isUuid } from '../../../common/ids/uuid-v7';
import { parseInput } from '../../../common/validation/parse-input';
import { PrismaService, TransactionRunner } from '../../../platform/database';
import { AuditLogger, auditActorOf } from '../../audit';

/** contracts/admin saved reply. */
export interface MacroView {
  id: string;
  title: string;
  body: { en: string; ar: string };
  sortOrder: number;
  updatedAt: Date;
}

const title = z.string({ error: 'is required' }).trim().min(1, 'is required').max(80);
const body = z.object({
  en: z.string({ error: 'is required' }).trim().min(1, 'is required').max(5000),
  ar: z.string().trim().max(5000).default(''),
});

const createSchema = z.object({ title, body, sort_order: z.number().int().min(0).max(1000).optional() }).strict();
const updateSchema = z
  .object({ title: title.optional(), body: body.optional(), sort_order: z.number().int().min(0).max(1000).optional() })
  .strict()
  .refine((u) => u.title !== undefined || u.body !== undefined || u.sort_order !== undefined, {
    message: 'nothing to change',
  });

/**
 * Saved replies (contracts/admin /support/macros). Everyone with `support.reply` uses and
 * edits them; a removed reply is kept (inactive) and no longer listed. Every change is audited.
 */
@Injectable()
export class SupportMacrosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** GET /support/macros: active replies in display order. */
  async list(actor: Actor | undefined): Promise<MacroView[]> {
    this.requireStaff(actor);
    const rows = await this.prisma.supportMacro.findMany({
      where: { active: true },
      orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }],
    });
    return rows.map(view);
  }

  /** POST /support/macros: a new reply goes last unless `sort_order` says otherwise. */
  async create(actor: Actor | undefined, input: unknown): Promise<MacroView> {
    const staff = this.requireStaff(actor);
    const data = parseInput(createSchema, input);
    const row = await this.transactions.run(async (tx) => {
      const last = await tx.supportMacro.aggregate({ where: { active: true }, _max: { sortOrder: true } });
      const created = await tx.supportMacro.create({
        data: {
          title: data.title,
          bodyEn: data.body.en,
          bodyAr: data.body.ar,
          sortOrder: data.sort_order ?? (last._max.sortOrder ?? 0) + 10,
          updatedByStaffId: staff.staffId,
          createdAt: this.clock.now(),
        },
      });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'support.macro.create',
        entityType: 'support_macro',
        entityId: created.id,
        changes: { after: { title: created.title } },
      });
      return created;
    });
    return view(row);
  }

  /** PATCH /support/macros/{id}. */
  async update(actor: Actor | undefined, id: string, input: unknown): Promise<MacroView> {
    const staff = this.requireStaff(actor);
    const data = parseInput(updateSchema, input);
    const existing = await this.find(id);
    const row = await this.transactions.run(async (tx) => {
      const updated = await tx.supportMacro.update({
        where: { id: existing.id },
        data: {
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.body !== undefined ? { bodyEn: data.body.en, bodyAr: data.body.ar } : {}),
          ...(data.sort_order !== undefined ? { sortOrder: data.sort_order } : {}),
          updatedByStaffId: staff.staffId,
        },
      });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'support.macro.update',
        entityType: 'support_macro',
        entityId: existing.id,
        changes: {
          before: { title: existing.title, sort_order: existing.sortOrder },
          after: { title: updated.title, sort_order: updated.sortOrder },
        },
      });
      return updated;
    });
    return view(row);
  }

  /** DELETE /support/macros/{id}: no longer offered; the row stays for the audit trail. */
  async remove(actor: Actor | undefined, id: string): Promise<void> {
    const staff = this.requireStaff(actor);
    const existing = await this.find(id);
    await this.transactions.run(async (tx) => {
      await tx.supportMacro.update({
        where: { id: existing.id },
        data: { active: false, updatedByStaffId: staff.staffId },
      });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'support.macro.delete',
        entityType: 'support_macro',
        entityId: existing.id,
        changes: { before: { title: existing.title } },
      });
    });
  }

  private async find(id: string) {
    const row = isUuid(id) ? await this.prisma.supportMacro.findFirst({ where: { id, active: true } }) : null;
    if (!row) throw new NotFoundError('Saved reply not found');
    return row;
  }

  private requireStaff(actor: Actor | undefined): StaffActor {
    if (!staffHas(actor, 'support.reply')) throw new ForbiddenError();
    return actor;
  }
}

function view(row: {
  id: string;
  title: string;
  bodyEn: string;
  bodyAr: string;
  sortOrder: number;
  updatedAt: Date;
}): MacroView {
  return {
    id: row.id,
    title: row.title,
    body: { en: row.bodyEn, ar: row.bodyAr },
    sortOrder: row.sortOrder,
    updatedAt: row.updatedAt,
  };
}
