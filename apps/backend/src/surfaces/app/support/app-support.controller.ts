import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Actor } from '../../../common/context/actor';
import { CurrentActor } from '../../../common/decorators/current-actor.decorator';
import { AppPageMeta, AppPaginationQueryDto, Page } from '../../../common/pagination';
import { SupportService, TicketDetailView, TicketMessageView, TicketView } from '../../../modules/support';

/** contracts/app `SupportTicket`: no assignee or deadline for the requester. */
function presentTicket(t: TicketView) {
  return {
    id: t.id,
    number: t.number,
    subject: t.subject,
    category: t.category,
    status: t.status,
    created_at: t.createdAt.toISOString(),
    last_message_at: t.lastMessageAt.toISOString(),
  };
}

/** contracts/app `SupportMessage`: staff replies are signed "Back of House". */
function presentMessage(m: TicketMessageView) {
  return {
    id: m.id,
    from: m.author.type === 'MEMBER' ? 'ME' : 'SUPPORT',
    author_name: m.author.name,
    body: m.body,
    created_at: m.createdAt.toISOString(),
  };
}

function presentDetail(t: TicketDetailView) {
  return { ...presentTicket(t), messages: t.messages.map(presentMessage) };
}

const OK = { description: 'OK', schema: { type: 'object', properties: { data: {}, meta: {} } } };
const OBJECT_BODY = { schema: { type: 'object' } };

/**
 * Contact support (contracts/app /support/tickets, /me/support/tickets*): individuals and
 * company accounts open tickets and reply. A company's tickets are shared by its team.
 */
@ApiTags('Support')
@ApiBearerAuth()
@Controller()
export class AppSupportController {
  constructor(private readonly support: SupportService) {}

  @Post('support/tickets')
  @ApiBody(OBJECT_BODY)
  @ApiCreatedResponse(OK)
  async open(@CurrentActor() actor: Actor | undefined, @Body() body: unknown) {
    return presentDetail(await this.support.open(actor, body));
  }

  @Get('me/support/tickets')
  @ApiOkResponse(OK)
  async mine(@CurrentActor() actor: Actor | undefined, @Query() query: AppPaginationQueryDto) {
    const { items, total } = await this.support.mine(actor, query);
    return new Page<ReturnType<typeof presentTicket>, AppPageMeta>(items.map(presentTicket), {
      page: query.page,
      page_size: query.page_size,
      has_more: query.page * query.page_size < total,
      total,
    });
  }

  @Get('me/support/tickets/:id')
  @ApiOkResponse(OK)
  async get(@CurrentActor() actor: Actor | undefined, @Param('id') id: string) {
    return presentDetail(await this.support.memberDetail(actor, id));
  }

  @Post('me/support/tickets/:id/messages')
  @ApiBody(OBJECT_BODY)
  @ApiCreatedResponse(OK)
  async reply(@CurrentActor() actor: Actor | undefined, @Param('id') id: string, @Body() body: unknown) {
    return presentMessage(await this.support.memberReply(actor, id, body));
  }
}
