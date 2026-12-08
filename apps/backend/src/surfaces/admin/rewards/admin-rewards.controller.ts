import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBody,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import type { Actor } from '../../../common/context/actor';
import { CurrentActor } from '../../../common/decorators/current-actor.decorator';
import { AdminPaginationQueryDto, OffsetPageMeta, Page } from '../../../common/pagination';
import { REDEMPTION_STATUSES, RedemptionView, RewardsService, RewardView } from '../../../modules/engagement';
import { VerificationReviewService } from '../../../modules/verification';
import { RequirePermission } from '../require-permission.decorator';

/** contracts/admin GET /redemptions query. */
export class RedemptionsQueryDto extends AdminPaginationQueryDto {
  @ApiPropertyOptional({ enum: REDEMPTION_STATUSES })
  @IsOptional()
  @IsIn(REDEMPTION_STATUSES)
  status?: string;
}

/** contracts/admin `Reward` (English, as the back office reads it). */
function presentReward(v: RewardView) {
  return {
    id: v.id,
    title: v.title.en,
    description: v.description.en || null,
    category: v.category,
    kind: v.kind,
    image_url: v.imageUrl,
    cost: v.cost,
    required_level: v.requiredLevel,
    // A member's lock; staff are never locked out.
    locked: false,
    remaining: v.stock,
    live: v.available,
  };
}

/** contracts/admin `RewardAdmin`. */
export function presentRewardAdmin(v: RewardView) {
  return {
    ...presentReward(v),
    title_i18n: v.title,
    description_i18n: v.description,
    stock: v.stock,
    redeemed_count: v.redeemedCount,
    partner: v.partner,
    highlight_days: v.highlightDays,
    benefits: v.benefits.en,
    benefits_i18n: v.benefits,
    steps: v.steps.en,
    steps_i18n: v.steps,
    note: v.note.en,
    note_i18n: v.note,
  };
}

/** contracts/admin `Redemption`. */
export function presentRedemptionAdmin(v: RedemptionView, verified: ReadonlySet<string>) {
  return {
    id: v.id,
    reward: presentReward(v.reward),
    user: {
      id: v.user.id,
      full_name: v.user.fullName,
      avatar_url: null,
      headline: null,
      city: null,
      verified: verified.has(v.user.id),
    },
    points_spent: v.pointsSpent,
    code: v.code,
    valid_until: v.validUntil?.toISOString() ?? null,
    status: v.status,
    created_at: v.createdAt.toISOString(),
    fulfilled_at: v.fulfilledAt?.toISOString() ?? null,
  };
}

const OK = { description: 'OK', schema: { type: 'object', properties: { data: {}, meta: {} } } };
const OBJECT_BODY = { schema: { type: 'object' } };

/** The rewards catalog in the back office (contracts/admin /rewards*). */
@ApiTags('Admin rewards & points')
@ApiCookieAuth('adminSession')
@Controller('rewards')
export class AdminRewardsController {
  constructor(private readonly rewards: RewardsService) {}

  @Get()
  @RequirePermission('rewards.view')
  @ApiOkResponse(OK)
  async list(@CurrentActor() actor: Actor | undefined) {
    const { items, kpis } = await this.rewards.adminList(actor);
    return { items: items.map(presentRewardAdmin), kpis };
  }

  @Post()
  @RequirePermission('rewards.manage')
  @ApiBody(OBJECT_BODY)
  @ApiCreatedResponse(OK)
  async create(@CurrentActor() actor: Actor | undefined, @Body() body: unknown) {
    return presentRewardAdmin(await this.rewards.create(actor, body));
  }

  @Patch(':id')
  @RequirePermission('rewards.manage')
  @ApiBody(OBJECT_BODY)
  @ApiOkResponse(OK)
  async update(@CurrentActor() actor: Actor | undefined, @Param('id') id: string, @Body() body: unknown) {
    return presentRewardAdmin(await this.rewards.update(actor, id, body));
  }
}

/** Redemptions waiting for Back of House (contracts/admin /redemptions*). */
@ApiTags('Admin rewards & points')
@ApiCookieAuth('adminSession')
@Controller('redemptions')
export class AdminRedemptionsController {
  constructor(
    private readonly rewards: RewardsService,
    private readonly verification: VerificationReviewService,
  ) {}

  @Get()
  @RequirePermission('rewards.view')
  @ApiOkResponse(OK)
  async list(@CurrentActor() actor: Actor | undefined, @Query() query: RedemptionsQueryDto) {
    const { items, total } = await this.rewards.redemptions(actor, query);
    const verified = await this.verification.verifiedUserIds(items.map((r) => r.user.id));
    return new Page<ReturnType<typeof presentRedemptionAdmin>, OffsetPageMeta>(
      items.map((r) => presentRedemptionAdmin(r, verified)),
      {
        page: query.page,
        page_size: query.page_size,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.page_size)),
      },
    );
  }

  @Post(':id/fulfil')
  @HttpCode(200)
  @RequirePermission('rewards.fulfil')
  @ApiOkResponse(OK)
  async fulfil(@CurrentActor() actor: Actor | undefined, @Param('id') id: string) {
    const redemption = await this.rewards.fulfil(actor, id);
    return presentRedemptionAdmin(redemption, await this.verification.verifiedUserIds([redemption.user.id]));
  }
}
