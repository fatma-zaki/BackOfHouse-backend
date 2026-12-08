import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { CLOCK, Clock } from '../../../common/clock/clock';
import { Actor, requireMember, StaffActor, staffHas } from '../../../common/context/actor';
import { DomainError, ErrorCode, ForbiddenError, NotFoundError, ValidationFailedError } from '../../../common/errors';
import { isUuid, uuidv7 } from '../../../common/ids/uuid-v7';
import { parseInput } from '../../../common/validation/parse-input';
import { Prisma } from '../../../generated/prisma/client';
import { PrismaService, TransactionRunner } from '../../../platform/database';
import { AuditLogger, auditActorOf } from '../../audit';
import { levelFor } from '../domain/points';
import {
  nextBenefitAt,
  REDEMPTION_STATUSES,
  redemptionCode,
  redemptionRefusal,
  REWARD_CATEGORIES,
  REWARD_KINDS,
  RedemptionStatus,
  RewardCategory,
  RewardKind,
} from '../domain/rewards';
import { PointsService } from './points.service';

/** A catalog entry before presentation (contracts/app `Reward`, contracts/admin `RewardAdmin`). */
export interface RewardView {
  id: string;
  category: RewardCategory;
  kind: RewardKind;
  title: { en: string; ar: string };
  description: { en: string; ar: string };
  cost: number;
  benefits: { en: string[]; ar: string[] };
  steps: { en: string[]; ar: string[] };
  note: { en: string; ar: string };
  imageUrl: string | null;
  available: boolean;
  requiredLevel: number | null;
  stock: number | null;
  partner: string | null;
  highlightDays: number | null;
  redeemedCount: number;
}

/** A redemption before presentation (contracts/app and contracts/admin `Redemption`). */
export interface RedemptionView {
  id: string;
  reward: RewardView;
  user: { id: string; fullName: string };
  pointsSpent: number;
  code: string;
  validUntil: Date | null;
  status: RedemptionStatus;
  createdAt: Date;
  fulfilledAt: Date | null;
  /** The member's balance right after redeeming (set on redeem only). */
  remainingBalance: number | null;
}

const localized = (max: number) =>
  z
    .object({
      en: z.string().trim().max(max, `must be at most ${max} characters`).default(''),
      ar: z.string().trim().max(max, `must be at most ${max} characters`).default(''),
    })
    .strict();

const lines = z.array(z.string().trim().min(1).max(300)).max(12);
const localizedLines = z.object({ en: lines.default([]), ar: lines.default([]) }).strict();

/**
 * contracts/admin `RewardAdmin` as input. Read-only fields (`id`, `redeemed_count`) are
 * accepted and ignored so the admin can send back what it read. Each `*_i18n` field
 * (title, description, benefits, steps, note) wins over its plain, English-only twin.
 */
const rewardSchema = z.object({
  id: z.string().optional(),
  redeemed_count: z.number().optional(),
  category: z.enum(REWARD_CATEGORIES, { error: `must be one of ${REWARD_CATEGORIES.join(', ')}` }),
  kind: z.enum(REWARD_KINDS, { error: `must be one of ${REWARD_KINDS.join(', ')}` }),
  title: z.string().trim().max(120).optional(),
  title_i18n: localized(120).optional(),
  description: z.string().trim().max(2000).optional(),
  description_i18n: localized(2000).optional(),
  // Priced 300–1,500 by policy (BQ-76); the hard limits only stop mistakes.
  cost: z.number().int('must be a whole number').min(1, 'must be at least 1').max(100_000),
  benefits: lines.optional(),
  benefits_i18n: localizedLines.optional(),
  steps: lines.optional(),
  steps_i18n: localizedLines.optional(),
  note: z.string().trim().max(500).optional(),
  note_i18n: localized(500).optional(),
  image_url: z.string().trim().url().max(2000).nullable().optional(),
  // `live` and `remaining` are the admin names for `available` and `stock`; either is accepted.
  available: z.boolean().optional(),
  live: z.boolean().optional(),
  locked: z.boolean().optional(),
  required_level: z.number().int().min(1).max(4).nullable().optional(),
  stock: z.number().int().min(0).nullable().optional(),
  remaining: z.number().int().min(0).nullable().optional(),
  partner: z.string().trim().max(120).nullable().optional(),
  highlight_days: z.number().int().min(1).max(365).nullable().optional(),
});

const redemptionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(['created_at', '-created_at']).optional(),
  status: z.enum(REDEMPTION_STATUSES).optional(),
});

const appListSchema = z.object({
  category: z.enum(REWARD_CATEGORIES).optional(),
  q: z.string().trim().max(100).optional(),
});

const rewardInclude = { _count: { select: { redemptions: true } } } as const;
type RewardRow = Prisma.RewardGetPayload<{ include: typeof rewardInclude }>;

const redemptionInclude = {
  reward: { include: rewardInclude },
  user: { select: { id: true, fullName: true } },
} as const;
type RedemptionRow = Prisma.RedemptionGetPayload<{ include: typeof redemptionInclude }>;

/**
 * The rewards catalog and redemptions (engagement, BQ-76). Redeeming is one transaction: the
 * reward row is locked, availability and stock are checked, the points are spent through
 * `PointsService.credit` (which locks the balance and refuses `INSUFFICIENT_POINTS`), the
 * stock is taken down and the redemption is written with its code.
 */
@Injectable()
export class RewardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionRunner,
    private readonly points: PointsService,
    private readonly audit: AuditLogger,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  // ---- The member ----

  /** GET /rewards: the whole catalog, cheapest first. Unavailable rewards show as "Coming soon". */
  async list(actor: Actor | undefined, input: unknown): Promise<RewardView[]> {
    requireMember(actor);
    const query = parseInput(appListSchema, input);
    const and: Prisma.RewardWhereInput[] = [];
    if (query.category) and.push({ category: query.category });
    if (query.q) {
      const like = { contains: query.q, mode: 'insensitive' as const };
      and.push({ OR: [{ titleEn: like }, { titleAr: like }, { descriptionEn: like }, { descriptionAr: like }] });
    }
    const rows = await this.prisma.reward.findMany({
      where: { AND: and },
      orderBy: [{ cost: 'asc' }, { id: 'asc' }],
      include: rewardInclude,
    });
    return rows.map(rewardView);
  }

  /** GET /rewards/{id}. */
  async get(actor: Actor | undefined, rewardId: string): Promise<RewardView> {
    requireMember(actor);
    return rewardView(await this.find(rewardId));
  }

  /**
   * POST /rewards/{id}/redeem. 409 `REWARD_UNAVAILABLE`, `OUT_OF_STOCK` or
   * `INSUFFICIENT_POINTS`; on success a negative REDEEMED_REWARD entry is in the history.
   */
  async redeem(actor: Actor | undefined, rewardId: string): Promise<RedemptionView> {
    const { userId } = requireMember(actor);
    if (!isUuid(rewardId)) throw new NotFoundError('Reward not found');
    return this.transactions.run(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM app.rewards WHERE id = ${rewardId}::uuid FOR UPDATE`;
      const reward = await tx.reward.findUnique({ where: { id: rewardId } });
      if (!reward) throw new NotFoundError('Reward not found');
      const held = await tx.pointBalance.findUnique({
        where: { userId },
        select: { balance: true, totalEarned: true },
      });
      const refusal = redemptionRefusal(reward, {
        balance: held?.balance ?? 0,
        level: levelFor(held?.totalEarned ?? 0),
      });
      if (refusal) throw new DomainError(ErrorCode[refusal], refusalMessage[refusal], HttpStatus.CONFLICT);

      const id = uuidv7(this.clock.now().getTime());
      // Locks the balance and refuses INSUFFICIENT_POINTS again under the lock.
      const entry = await this.points.credit({
        userId,
        amount: -reward.cost,
        type: 'REWARD_REDEMPTION',
        title: reward.titleEn,
        source: { type: 'redemption', id },
        idempotencyKey: `reward_redemption:${id}`,
      });
      if (!entry) throw new Error('A new redemption id was already in the ledger');
      if (reward.stock !== null) {
        await tx.reward.update({ where: { id: reward.id }, data: { stock: { decrement: 1 } } });
      }
      const row = await tx.redemption.create({
        data: {
          id,
          rewardId: reward.id,
          userId,
          pointsSpent: reward.cost,
          code: await this.uniqueCode(tx),
          ledgerEntryId: entry.id,
          createdAt: this.clock.now(),
        },
        include: redemptionInclude,
      });
      const after = await tx.pointBalance.findUnique({ where: { userId }, select: { balance: true } });
      return { ...redemptionView(row), remainingBalance: after?.balance ?? 0 };
    });
  }

  /** contracts/app `PointsSummary.next_benefit_at`. */
  async nextBenefitAt(balance: number, fallback: number): Promise<number> {
    const rows = await this.prisma.reward.findMany({
      where: { available: true, OR: [{ stock: null }, { stock: { gt: 0 } }] },
      select: { cost: true },
    });
    return nextBenefitAt(
      rows.map((r) => r.cost),
      balance,
      fallback,
    );
  }

  // ---- The back office ----

  /** GET /rewards (`rewards.view`) with KPIs. */
  async adminList(actor: Actor | undefined): Promise<{
    items: RewardView[];
    kpis: { key: string; label: string; value: number; display: string }[];
  }> {
    this.requireStaff(actor, 'rewards.view');
    const [rows, pending, redeemed, spent] = await Promise.all([
      this.prisma.reward.findMany({ orderBy: [{ category: 'asc' }, { cost: 'asc' }], include: rewardInclude }),
      this.prisma.redemption.count({ where: { status: 'PENDING_FULFILMENT' } }),
      this.prisma.redemption.count({ where: { status: { not: 'CANCELLED' } } }),
      this.prisma.redemption.aggregate({ where: { status: { not: 'CANCELLED' } }, _sum: { pointsSpent: true } }),
    ]);
    const kpi = (key: string, label: string, value: number) => ({ key, label, value, display: String(value) });
    return {
      items: rows.map(rewardView),
      kpis: [
        kpi('available_rewards', 'Available rewards', rows.filter((r) => r.available).length),
        kpi('redemptions', 'Redemptions', redeemed),
        kpi('pending_fulfilment', 'Waiting to be fulfilled', pending),
        kpi('points_spent', 'Points spent', spent._sum.pointsSpent ?? 0),
      ],
    };
  }

  /** POST /rewards (`rewards.manage`). New rewards start unavailable unless `available` says so. */
  async create(actor: Actor | undefined, input: unknown): Promise<RewardView> {
    const staff = this.requireStaff(actor, 'rewards.manage');
    const data = parseInput(rewardSchema, input);
    const title = data.title_i18n ?? { en: data.title ?? '', ar: '' };
    if (!title.en) {
      throw new ValidationFailedError({ title: ['an English title is required'] });
    }
    const description = data.description_i18n ?? { en: data.description ?? '', ar: '' };
    const benefits = data.benefits_i18n ?? { en: data.benefits ?? [], ar: [] };
    const steps = data.steps_i18n ?? { en: data.steps ?? [], ar: [] };
    const note = data.note_i18n ?? { en: data.note ?? '', ar: '' };
    return this.transactions.run(async (tx) => {
      const row = await tx.reward.create({
        data: {
          id: uuidv7(this.clock.now().getTime()),
          category: data.category,
          kind: data.kind,
          titleEn: title.en,
          titleAr: title.ar,
          descriptionEn: description.en,
          descriptionAr: description.ar,
          cost: data.cost,
          benefitsEn: benefits.en,
          benefitsAr: benefits.ar,
          stepsEn: steps.en,
          stepsAr: steps.ar,
          noteEn: note.en,
          noteAr: note.ar,
          imageUrl: data.image_url ?? null,
          available: data.live ?? data.available ?? false,
          requiredLevel: data.required_level ?? null,
          stock: data.stock ?? data.remaining ?? null,
          partner: data.partner ?? null,
          highlightDays: data.kind === 'HIGHLIGHT' ? (data.highlight_days ?? null) : null,
          createdByStaffId: staff.staffId,
          updatedByStaffId: staff.staffId,
        },
        include: rewardInclude,
      });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'reward.create',
        entityType: 'rewards',
        entityId: row.id,
        changes: { after: { title: row.titleEn, cost: row.cost, available: row.available, stock: row.stock } },
      });
      return rewardView(row);
    });
  }

  /** PATCH /rewards/{id} (`rewards.manage`): edit, or switch it on or off with `available`. */
  async update(actor: Actor | undefined, rewardId: string, input: unknown): Promise<RewardView> {
    const staff = this.requireStaff(actor, 'rewards.manage');
    const data = parseInput(rewardSchema.partial(), input);
    return this.transactions.run(async (tx) => {
      const before = await this.find(rewardId);
      const title = data.title_i18n ?? (data.title !== undefined ? { en: data.title, ar: before.titleAr } : null);
      if (title && !title.en) {
        throw new ValidationFailedError({ title: ['an English title is required'] });
      }
      const description =
        data.description_i18n ??
        (data.description !== undefined ? { en: data.description, ar: before.descriptionAr } : null);
      // A plain field edits the English text only and keeps the Arabic, as for the title.
      const benefits =
        data.benefits_i18n ?? (data.benefits !== undefined ? { en: data.benefits, ar: before.benefitsAr } : null);
      const steps = data.steps_i18n ?? (data.steps !== undefined ? { en: data.steps, ar: before.stepsAr } : null);
      const note = data.note_i18n ?? (data.note !== undefined ? { en: data.note, ar: before.noteAr } : null);
      const kind = data.kind ?? before.kind;
      const live = data.live ?? data.available;
      const stock = data.stock !== undefined ? data.stock : data.remaining;
      const row = await tx.reward.update({
        where: { id: before.id },
        data: {
          ...(data.category !== undefined ? { category: data.category } : {}),
          ...(data.kind !== undefined ? { kind: data.kind } : {}),
          ...(title ? { titleEn: title.en, titleAr: title.ar } : {}),
          ...(description ? { descriptionEn: description.en, descriptionAr: description.ar } : {}),
          ...(data.cost !== undefined ? { cost: data.cost } : {}),
          ...(benefits ? { benefitsEn: benefits.en, benefitsAr: benefits.ar } : {}),
          ...(steps ? { stepsEn: steps.en, stepsAr: steps.ar } : {}),
          ...(note ? { noteEn: note.en, noteAr: note.ar } : {}),
          ...(data.image_url !== undefined ? { imageUrl: data.image_url } : {}),
          ...(live !== undefined ? { available: live } : {}),
          ...(stock !== undefined ? { stock } : {}),
          ...(data.required_level !== undefined ? { requiredLevel: data.required_level } : {}),
          ...(data.partner !== undefined ? { partner: data.partner } : {}),
          ...(kind !== 'HIGHLIGHT'
            ? { highlightDays: null }
            : data.highlight_days !== undefined
              ? { highlightDays: data.highlight_days }
              : {}),
          updatedByStaffId: staff.staffId,
        },
        include: rewardInclude,
      });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'reward.update',
        entityType: 'rewards',
        entityId: row.id,
        changes: {
          before: { title: before.titleEn, cost: before.cost, available: before.available, stock: before.stock },
          after: { title: row.titleEn, cost: row.cost, available: row.available, stock: row.stock },
        },
      });
      return rewardView(row);
    });
  }

  /** GET /redemptions (`rewards.view`), newest first unless `sort` says otherwise. */
  async redemptions(actor: Actor | undefined, input: unknown): Promise<{ items: RedemptionView[]; total: number }> {
    this.requireStaff(actor, 'rewards.view');
    const query = parseInput(redemptionsQuerySchema, input);
    const where: Prisma.RedemptionWhereInput = query.status ? { status: query.status } : {};
    const [rows, total] = await Promise.all([
      this.prisma.redemption.findMany({
        where,
        orderBy: [{ createdAt: query.sort === 'created_at' ? 'asc' : 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.page_size,
        take: query.page_size,
        include: redemptionInclude,
      }),
      this.prisma.redemption.count({ where }),
    ]);
    return { items: rows.map(redemptionView), total };
  }

  /** POST /redemptions/{id}/fulfil (`rewards.fulfil`). Only a pending redemption (409 `INVALID_TRANSITION`). */
  async fulfil(actor: Actor | undefined, redemptionId: string): Promise<RedemptionView> {
    const staff = this.requireStaff(actor, 'rewards.fulfil');
    if (!isUuid(redemptionId)) throw new NotFoundError('Redemption not found');
    return this.transactions.run(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM app.redemptions WHERE id = ${redemptionId}::uuid FOR UPDATE`;
      const current = await tx.redemption.findUnique({ where: { id: redemptionId } });
      if (!current) throw new NotFoundError('Redemption not found');
      if (current.status !== 'PENDING_FULFILMENT') {
        throw new DomainError(
          ErrorCode.INVALID_TRANSITION,
          'Only a redemption waiting to be fulfilled can be fulfilled',
          HttpStatus.CONFLICT,
        );
      }
      const row = await tx.redemption.update({
        where: { id: current.id },
        data: { status: 'FULFILLED', fulfilledAt: this.clock.now(), fulfilledByStaffId: staff.staffId },
        include: redemptionInclude,
      });
      await this.audit.record({
        actor: auditActorOf(staff),
        action: 'redemption.fulfil',
        entityType: 'redemptions',
        entityId: row.id,
        changes: { before: { status: current.status }, after: { status: row.status } },
      });
      return redemptionView(row);
    });
  }

  // ---- Helpers ----

  private async find(rewardId: string): Promise<RewardRow> {
    const row = isUuid(rewardId)
      ? await this.prisma.reward.findUnique({ where: { id: rewardId }, include: rewardInclude })
      : null;
    if (!row) throw new NotFoundError('Reward not found');
    return row;
  }

  /** A code not used before; a clash is astronomically rare but cheap to rule out. */
  private async uniqueCode(tx: Prisma.TransactionClient): Promise<string> {
    for (;;) {
      const code = redemptionCode();
      if (!(await tx.redemption.count({ where: { code } }))) return code;
    }
  }

  private requireStaff(actor: Actor | undefined, permission: string): StaffActor {
    if (!staffHas(actor, permission)) throw new ForbiddenError();
    return actor;
  }
}

const refusalMessage = {
  REWARD_UNAVAILABLE: 'This reward is not available yet',
  LEVEL_TOO_LOW: 'Your level is below what this reward needs',
  OUT_OF_STOCK: 'This reward is out of stock',
  INSUFFICIENT_POINTS: 'Not enough points',
} as const;

function rewardView(row: RewardRow): RewardView {
  return {
    id: row.id,
    category: row.category,
    kind: row.kind,
    title: { en: row.titleEn, ar: row.titleAr },
    description: { en: row.descriptionEn, ar: row.descriptionAr },
    cost: row.cost,
    benefits: { en: row.benefitsEn, ar: row.benefitsAr },
    steps: { en: row.stepsEn, ar: row.stepsAr },
    note: { en: row.noteEn, ar: row.noteAr },
    imageUrl: row.imageUrl,
    available: row.available,
    requiredLevel: row.requiredLevel,
    stock: row.stock,
    partner: row.partner,
    highlightDays: row.highlightDays,
    redeemedCount: row._count.redemptions,
  };
}

function redemptionView(row: RedemptionRow): RedemptionView {
  return {
    id: row.id,
    reward: rewardView(row.reward),
    user: { id: row.user.id, fullName: row.user.fullName },
    pointsSpent: row.pointsSpent,
    code: row.code,
    validUntil: row.validUntil,
    status: row.status,
    createdAt: row.createdAt,
    fulfilledAt: row.fulfilledAt,
    remainingBalance: null,
  };
}
