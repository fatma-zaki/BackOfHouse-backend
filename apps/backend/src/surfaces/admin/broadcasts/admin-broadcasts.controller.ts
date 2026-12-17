import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBody,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Actor } from '../../../common/context/actor';
import { CurrentActor } from '../../../common/decorators/current-actor.decorator';
import { AdminPaginationQueryDto, adminPage } from '../../../common/pagination';
import { BroadcastsService, BroadcastView } from '../../../modules/broadcasts';
import { SkipAuditAssert } from '../audit-assert.interceptor';
import { RequirePermission } from '../require-permission.decorator';

/** contracts/admin `Broadcast`. */
export function presentBroadcast(b: BroadcastView) {
  return {
    id: b.id,
    title: b.title,
    body: b.body,
    channels: b.channels,
    audience: b.audience,
    marketing: b.marketing,
    estimated_reach: b.estimatedReach,
    status: b.status,
    scheduled_at: b.scheduledAt?.toISOString() ?? null,
    sent_at: b.sentAt?.toISOString() ?? null,
    sent_count: b.sentCount,
    open_rate: b.openRate,
    created_by: b.createdBy,
    created_at: b.createdAt.toISOString(),
  };
}

const OK = { description: 'OK', schema: { type: 'object', properties: { data: {}, meta: {} } } };
const OBJECT_BODY = { schema: { type: 'object' } };

/** Broadcasts to members (contracts/admin /broadcasts*). */
@ApiTags('Admin broadcasts')
@ApiCookieAuth('adminSession')
@Controller('broadcasts')
export class AdminBroadcastsController {
  constructor(private readonly broadcasts: BroadcastsService) {}

  @Get()
  @RequirePermission('broadcasts.view')
  @ApiOkResponse(OK)
  async list(@CurrentActor() actor: Actor | undefined, @Query() query: AdminPaginationQueryDto) {
    const page = await this.broadcasts.list(actor, query);
    return adminPage(page.items.map(presentBroadcast), { page: page.page, page_size: page.pageSize }, page.total);
  }

  @Post()
  @RequirePermission('broadcasts.manage')
  @ApiBody(OBJECT_BODY)
  @ApiCreatedResponse(OK)
  async create(@CurrentActor() actor: Actor | undefined, @Body() body: unknown) {
    return presentBroadcast(await this.broadcasts.create(actor, body));
  }

  /** A count, not a change: nothing to audit. */
  @Post('estimate')
  @HttpCode(200)
  @RequirePermission('broadcasts.manage')
  @SkipAuditAssert()
  @ApiBody(OBJECT_BODY)
  @ApiOkResponse(OK)
  async estimate(@CurrentActor() actor: Actor | undefined, @Body() body: unknown) {
    return { reach: await this.broadcasts.estimate(actor, body) };
  }

  @Get(':id')
  @RequirePermission('broadcasts.view')
  @ApiOkResponse(OK)
  async get(@CurrentActor() actor: Actor | undefined, @Param('id') id: string) {
    return presentBroadcast(await this.broadcasts.get(actor, id));
  }

  @Patch(':id')
  @RequirePermission('broadcasts.manage')
  @ApiBody(OBJECT_BODY)
  @ApiOkResponse(OK)
  async update(@CurrentActor() actor: Actor | undefined, @Param('id') id: string, @Body() body: unknown) {
    return presentBroadcast(await this.broadcasts.update(actor, id, body));
  }

  @Post(':id/schedule')
  @HttpCode(200)
  @RequirePermission('broadcasts.manage')
  @ApiBody(OBJECT_BODY)
  @ApiOkResponse(OK)
  async schedule(@CurrentActor() actor: Actor | undefined, @Param('id') id: string, @Body() body: unknown) {
    return presentBroadcast(await this.broadcasts.schedule(actor, id, body));
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @RequirePermission('broadcasts.manage')
  @ApiOkResponse(OK)
  async cancel(@CurrentActor() actor: Actor | undefined, @Param('id') id: string) {
    return presentBroadcast(await this.broadcasts.cancel(actor, id));
  }

  @Post(':id/test')
  @HttpCode(204)
  @RequirePermission('broadcasts.manage')
  @ApiNoContentResponse({ description: 'Sent to the caller' })
  async test(@CurrentActor() actor: Actor | undefined, @Param('id') id: string): Promise<void> {
    await this.broadcasts.sendTest(actor, id);
  }
}
