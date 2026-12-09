import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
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
import { SupportContextService } from '../../../modules/backoffice';
import {
  SUPPORT_CATEGORIES,
  SUPPORT_VIEWS,
  SupportService,
  TicketMessageView,
  TicketView,
} from '../../../modules/support';
import { RequirePermission } from '../require-permission.decorator';

/** contracts/admin GET /support/tickets query (validated again in the service). */
export class SupportTicketsQueryDto extends AdminPaginationQueryDto {
  @ApiPropertyOptional({ enum: SUPPORT_VIEWS })
  @IsOptional()
  @IsIn(SUPPORT_VIEWS)
  view?: string;

  @ApiPropertyOptional({ enum: SUPPORT_CATEGORIES })
  @IsOptional()
  @IsIn(SUPPORT_CATEGORIES)
  category?: string;
}

/** contracts/admin `Ticket`. */
export function presentTicket(t: TicketView) {
  return {
    id: t.id,
    number: t.number,
    requester: { type: t.requester.type, id: t.requester.id, name: t.requester.name },
    subject: t.subject,
    category: t.category,
    status: t.status,
    assignee: t.assignee,
    first_reply_due_at: t.firstReplyDueAt.toISOString(),
    sla_state: t.slaState,
    created_at: t.createdAt.toISOString(),
    last_message_at: t.lastMessageAt.toISOString(),
  };
}

/** contracts/admin `TicketMessage`. Attachments wait for the upload pipeline (TQ-10). */
export function presentTicketMessage(m: TicketMessageView) {
  return {
    id: m.id,
    author: m.author,
    body: m.body,
    internal: m.internal,
    attachments: [],
    created_at: m.createdAt.toISOString(),
  };
}

const OK = { description: 'OK', schema: { type: 'object', properties: { data: {}, meta: {} } } };
const OBJECT_BODY = { schema: { type: 'object' } };

/** The support inbox (contracts/admin /support/*). */
@ApiTags('Admin support')
@ApiCookieAuth('adminSession')
@Controller('support')
export class AdminSupportController {
  constructor(
    private readonly support: SupportService,
    private readonly context: SupportContextService,
  ) {}

  @Get('tickets')
  @RequirePermission('support.view')
  @ApiOkResponse(OK)
  async list(@CurrentActor() actor: Actor | undefined, @Query() query: SupportTicketsQueryDto) {
    const [{ items, total }, counts] = await Promise.all([this.support.list(actor, query), this.support.counts(actor)]);
    return new Page<ReturnType<typeof presentTicket>, OffsetPageMeta>(
      items.map(presentTicket),
      {
        page: query.page,
        page_size: query.page_size,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.page_size)),
      },
      { counts },
    );
  }

  @Get('tickets/:id')
  @RequirePermission('support.view')
  @ApiOkResponse(OK)
  async get(@CurrentActor() actor: Actor | undefined, @Param('id') id: string) {
    const ticket = await this.support.get(actor, id);
    const context = await this.context.of(ticket.requester.userId, ticket.id);
    return {
      ...presentTicket(ticket),
      messages: ticket.messages.map(presentTicketMessage),
      related: context.related,
      requester_summary: context.summary,
    };
  }

  @Patch('tickets/:id')
  @RequirePermission('support.reply')
  @ApiBody(OBJECT_BODY)
  @ApiOkResponse(OK)
  async update(@CurrentActor() actor: Actor | undefined, @Param('id') id: string, @Body() body: unknown) {
    return presentTicket(await this.support.update(actor, id, body));
  }

  @Post('tickets/:id/messages')
  @RequirePermission('support.reply')
  @ApiBody(OBJECT_BODY)
  @ApiCreatedResponse(OK)
  async reply(@CurrentActor() actor: Actor | undefined, @Param('id') id: string, @Body() body: unknown) {
    return presentTicketMessage(await this.support.reply(actor, id, body));
  }

  @Get('macros')
  @RequirePermission('support.reply')
  @ApiOkResponse(OK)
  async macros(@CurrentActor() actor: Actor | undefined) {
    return this.support.macros(actor);
  }
}
