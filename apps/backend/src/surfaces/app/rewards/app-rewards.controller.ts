import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import type { Actor } from '../../../common/context/actor';
import { RequestContext } from '../../../common/context/request-context';
import { CurrentActor } from '../../../common/decorators/current-actor.decorator';
import type { Locale } from '../../../common/i18n/locale';
import { REWARD_CATEGORIES, RedemptionView, RewardsService, RewardView } from '../../../modules/engagement';
import { IndividualsOnly } from '../account-context';

/** contracts/app GET /rewards query. */
export class RewardsQueryDto {
  @ApiPropertyOptional({ enum: REWARD_CATEGORIES })
  @IsOptional()
  @IsIn(REWARD_CATEGORIES)
  category?: string;

  @ApiPropertyOptional({ description: 'Free-text search, case-insensitive' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

const text = (value: { en: string; ar: string }, locale: Locale) => (locale === 'ar' && value.ar ? value.ar : value.en);
const list = (value: { en: string[]; ar: string[] }, locale: Locale) =>
  locale === 'ar' && value.ar.length > 0 ? value.ar : value.en;

/** contracts/app `Reward`, in the request language. */
export function presentReward(v: RewardView, locale: Locale) {
  return {
    id: v.id,
    category: v.category,
    kind: v.kind,
    title: text(v.title, locale),
    description: text(v.description, locale),
    cost: v.cost,
    benefits: list(v.benefits, locale),
    steps: list(v.steps, locale),
    note: text(v.note, locale),
    image_url: v.imageUrl,
    available: v.available,
    required_level: v.requiredLevel,
  };
}

/** contracts/app `Redemption`. */
export function presentRedemption(v: RedemptionView, locale: Locale) {
  return {
    reward: presentReward(v.reward, locale),
    code: v.code,
    remaining_balance: v.remainingBalance ?? 0,
    valid_until: v.validUntil?.toISOString() ?? null,
  };
}

const OK = { description: 'OK', schema: { type: 'object', properties: { data: {} } } };

/** The rewards catalog and redeeming (contracts/app /rewards*). Individuals only. */
@ApiTags('Rewards')
@ApiBearerAuth()
@IndividualsOnly()
@Controller('rewards')
export class AppRewardsController {
  constructor(private readonly rewards: RewardsService) {}

  @Get()
  @ApiOkResponse(OK)
  async list(@CurrentActor() actor: Actor | undefined, @Query() query: RewardsQueryDto) {
    const locale = RequestContext.locale();
    return (await this.rewards.list(actor, query)).map((r) => presentReward(r, locale));
  }

  @Get(':id')
  @ApiOkResponse(OK)
  async detail(@CurrentActor() actor: Actor | undefined, @Param('id') id: string) {
    return presentReward(await this.rewards.get(actor, id), RequestContext.locale());
  }

  @Post(':id/redeem')
  @ApiCreatedResponse(OK)
  async redeem(@CurrentActor() actor: Actor | undefined, @Param('id') id: string) {
    return presentRedemption(await this.rewards.redeem(actor, id), RequestContext.locale());
  }
}
