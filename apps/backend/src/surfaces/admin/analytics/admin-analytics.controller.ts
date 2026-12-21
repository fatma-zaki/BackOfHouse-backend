import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, Matches } from 'class-validator';
import type { Actor } from '../../../common/context/actor';
import { CurrentActor } from '../../../common/decorators/current-actor.decorator';
import { ANALYTICS_TABS, AnalyticsService } from '../../../modules/backoffice';
import { OpportunityReviewService } from '../../../modules/opportunities';
import {
  DashboardRangeQueryDto,
  presentBreakdown,
  presentKpi,
  presentSeries,
} from '../dashboards/dashboard-presenters';
import { presentOpportunityAdmin } from '../opportunities/admin-opportunities.controller';
import { RequirePermission } from '../require-permission.decorator';

export class AnalyticsKpisQueryDto extends DashboardRangeQueryDto {
  @ApiPropertyOptional({ enum: ANALYTICS_TABS })
  @IsOptional()
  @IsIn(ANALYTICS_TABS)
  tab?: string;
}

export class AnalyticsSeriesQueryDto extends DashboardRangeQueryDto {
  @ApiPropertyOptional({ enum: ['DAY', 'WEEK', 'MONTH'] })
  @IsOptional()
  @IsIn(['DAY', 'WEEK', 'MONTH'])
  granularity?: string;
}

export class AnalyticsTopQueryDto extends DashboardRangeQueryDto {
  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @Matches(/^\d{1,2}$/)
  limit?: string;
}

const OK = { description: 'OK', schema: { type: 'object', properties: { data: {} } } };

/** Analytics (contracts/admin /analytics/*). Read-only, `analytics.view`. */
@ApiTags('Admin analytics')
@ApiCookieAuth('adminSession')
@Controller('analytics')
export class AdminAnalyticsController {
  constructor(
    private readonly analytics: AnalyticsService,
    private readonly opportunities: OpportunityReviewService,
  ) {}

  @Get('kpis')
  @RequirePermission('analytics.view')
  @ApiOkResponse(OK)
  async kpis(@CurrentActor() actor: Actor | undefined, @Query() query: AnalyticsKpisQueryDto) {
    return (await this.analytics.kpis(actor, query)).kpis.map(presentKpi);
  }

  @Get('series/:key')
  @RequirePermission('analytics.view')
  @ApiOkResponse(OK)
  async series(
    @CurrentActor() actor: Actor | undefined,
    @Param('key') key: string,
    @Query() query: AnalyticsSeriesQueryDto,
  ) {
    return presentSeries(await this.analytics.series(actor, key, query));
  }

  @Get('breakdowns/:key')
  @RequirePermission('analytics.view')
  @ApiOkResponse(OK)
  async breakdown(
    @CurrentActor() actor: Actor | undefined,
    @Param('key') key: string,
    @Query() query: DashboardRangeQueryDto,
  ) {
    return presentBreakdown(await this.analytics.breakdown(actor, key, query));
  }

  @Get('top-opportunities')
  @RequirePermission('analytics.view')
  @ApiOkResponse(OK)
  async top(@CurrentActor() actor: Actor | undefined, @Query() query: AnalyticsTopQueryDto) {
    const stats = await this.analytics.topOpportunities(actor, query);
    const views = new Map(
      (await this.opportunities.summaries(stats.map((s) => s.opportunityId))).map((v) => [v.id, v]),
    );
    return stats.flatMap((s) => {
      const opportunity = views.get(s.opportunityId);
      return opportunity
        ? [
            {
              opportunity: presentOpportunityAdmin(opportunity),
              views: s.views,
              applications: s.applications,
              conversion: s.conversion,
            },
          ]
        : [];
    });
  }
}
