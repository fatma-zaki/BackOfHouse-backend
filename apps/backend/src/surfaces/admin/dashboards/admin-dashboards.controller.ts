import { Controller, Get, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import type { Actor } from '../../../common/context/actor';
import { CurrentActor } from '../../../common/decorators/current-actor.decorator';
import { DashboardsService, QUEUE_KINDS, QueueItemView, ReportsService } from '../../../modules/backoffice';
import { ArticlesService } from '../../../modules/content';
import { SupportService } from '../../../modules/support';
import { presentArticle } from '../news/admin-articles.controller';
import {
  DashboardRangeQueryDto,
  presentBreakdown,
  presentKpi,
  presentSavedReport,
  presentSeries,
} from './dashboard-presenters';
import { RequirePermission } from '../require-permission.decorator';
import { presentTicket } from '../support/admin-support.controller';

const SUPPORT_HOME_VIEWS = ['MINE', 'SHARED', 'WAITING'] as const;

export class ReviewerHomeQueryDto {
  @ApiPropertyOptional({ enum: QUEUE_KINDS })
  @IsOptional()
  @IsIn(QUEUE_KINDS)
  kind?: string;
}

export class SupportHomeQueryDto {
  @ApiPropertyOptional({ enum: SUPPORT_HOME_VIEWS })
  @IsOptional()
  @IsIn(SUPPORT_HOME_VIEWS)
  view?: (typeof SUPPORT_HOME_VIEWS)[number];
}

const presentQueueItem = (q: QueueItemView) => ({
  kind: q.kind,
  id: q.id,
  title: q.title,
  subtitle: q.subtitle,
  due_at: q.dueAt.toISOString(),
  sla_state: q.slaState,
  route: q.route,
});

const OK = { description: 'OK', schema: { type: 'object', properties: { data: {} } } };

/** The admin home pages (contracts/admin /overview, /my-work/*). Read-only. */
@ApiTags('Admin dashboards')
@ApiCookieAuth('adminSession')
@Controller()
export class AdminDashboardsController {
  constructor(
    private readonly dashboards: DashboardsService,
    private readonly articles: ArticlesService,
    private readonly support: SupportService,
    private readonly reports: ReportsService,
  ) {}

  @Get('overview')
  @RequirePermission('dashboard.overview')
  @ApiOkResponse(OK)
  async overview(@CurrentActor() actor: Actor | undefined, @Query() query: DashboardRangeQueryDto) {
    const o = await this.dashboards.overview(actor, query);
    return {
      range: o.range,
      kpis: o.kpis.map(presentKpi),
      daily_signups: presentSeries(o.dailySignups),
      attention: o.attention,
      funnel: presentBreakdown(o.funnel),
      activity: o.activity.map(({ entry, tone }) => ({
        text: `${entry.actor.name} · ${entry.action}${entry.target?.label ? ` · ${entry.target.label}` : ''}`,
        at: entry.at.toISOString(),
        tone,
        action: entry.action,
        actor: { type: entry.actor.type, name: entry.actor.name },
        target: entry.target,
      })),
    };
  }

  @Get('my-work/reviewer')
  @RequirePermission('opportunities.review')
  @ApiOkResponse(OK)
  async reviewer(@CurrentActor() actor: Actor | undefined, @Query() query: ReviewerHomeQueryDto) {
    const home = await this.dashboards.reviewerHome(actor, query);
    return {
      kpis: home.kpis.map(presentKpi),
      queue: home.queue.map(presentQueueItem),
      counts: home.counts,
      recent_decisions: home.recentDecisions.map((d) => ({
        kind: d.kind,
        title: d.title,
        subtitle: d.subtitle,
        decision: d.decision,
        at: d.at.toISOString(),
      })),
    };
  }

  @Get('my-work/editor')
  @RequirePermission('news.manage')
  @ApiOkResponse(OK)
  async editor(@CurrentActor() actor: Actor | undefined) {
    const [desk, drafts] = await Promise.all([
      this.dashboards.editorDesk(actor),
      this.articles.list(actor, { page: 1, page_size: 5, status: 'DRAFT', sort: '-updated_at' }),
    ]);
    return {
      kpis: desk.kpis.map(presentKpi),
      week: desk.week.map((d) => ({
        date: d.date,
        items: d.items.map((i) => ({ article_id: i.articleId, label: i.label, status: i.status })),
      })),
      drafts: drafts.items.map(presentArticle),
      most_read: presentBreakdown(desk.mostRead),
    };
  }

  @Get('my-work/support')
  @RequirePermission('support.reply')
  @ApiOkResponse(OK)
  async supportHome(@CurrentActor() actor: Actor | undefined, @Query() query: SupportHomeQueryDto) {
    const [stats, tickets] = await Promise.all([
      this.dashboards.supportHome(actor),
      this.support.list(actor, { view: query.view ?? 'MINE', page: 1, page_size: 10 }),
    ]);
    return {
      kpis: stats.kpis.map(presentKpi),
      tickets: tickets.items.map(presentTicket),
      by_topic: presentBreakdown(stats.byTopic),
    };
  }

  @Get('my-work/analyst')
  @RequirePermission('analytics.view')
  @ApiOkResponse(OK)
  async analyst(@CurrentActor() actor: Actor | undefined, @Query() query: DashboardRangeQueryDto) {
    const home = await this.dashboards.analystHome(actor, query);
    return {
      range: home.range,
      kpis: home.kpis.map(presentKpi),
      saved_reports: (await this.reports.savedReports(actor)).map(presentSavedReport),
      applications_per_week: presentSeries(home.applicationsPerWeek),
    };
  }
}
