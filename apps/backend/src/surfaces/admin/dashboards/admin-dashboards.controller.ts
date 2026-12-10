import { Controller, Get, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, Matches } from 'class-validator';
import type { Actor } from '../../../common/context/actor';
import { CurrentActor } from '../../../common/decorators/current-actor.decorator';
import {
  BreakdownView,
  DashboardsService,
  KpiView,
  QUEUE_KINDS,
  QueueItemView,
  SeriesView,
} from '../../../modules/backoffice';
import { ArticlesService } from '../../../modules/content';
import { SupportService } from '../../../modules/support';
import { presentArticle } from '../news/admin-articles.controller';
import { RequirePermission } from '../require-permission.decorator';
import { presentTicket } from '../support/admin-support.controller';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SUPPORT_HOME_VIEWS = ['MINE', 'SHARED', 'WAITING'] as const;

/** contracts/admin `from`/`to` (Riyadh days, inclusive; the last 30 days by default). */
export class DashboardRangeQueryDto {
  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE)
  from?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE)
  to?: string;
}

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

const presentKpi = (k: KpiView) => ({ key: k.key, value: k.value, display: k.display, delta: k.delta });
const presentSeries = (s: SeriesView) => ({
  key: s.key,
  granularity: s.granularity,
  points: s.points,
  summary: s.summary,
});
const presentBreakdown = (b: BreakdownView) => ({ key: b.key, items: b.items, summary: b.summary });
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
      // Saved reports arrive with the reports phase.
      saved_reports: [],
      applications_per_week: presentSeries(home.applicationsPerWeek),
    };
  }
}
