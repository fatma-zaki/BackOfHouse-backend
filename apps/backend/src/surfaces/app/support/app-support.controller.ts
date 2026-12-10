import { Body, Controller, Get, HttpCode, Param, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Actor } from '../../../common/context/actor';
import { CurrentActor } from '../../../common/decorators/current-actor.decorator';
import { FileTooLargeInterceptor } from '../../../common/interceptors/file-too-large.interceptor';
import { AppPageMeta, AppPaginationQueryDto, Page } from '../../../common/pagination';
import {
  AttachmentView,
  SupportAttachmentsService,
  SupportService,
  TicketDetailView,
  TicketMessageView,
  TicketView,
  UploadedAttachment,
} from '../../../modules/support';
import { MAX_DOCUMENT_BYTES } from '../../../platform/storage';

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
    rating: t.satisfaction?.rating ?? null,
    can_rate: (t.status === 'SOLVED' || t.status === 'CLOSED') && !t.satisfaction,
  };
}

/** contracts/app `SupportAttachment`: the URL is short-lived. */
function presentAttachment(a: AttachmentView) {
  return { id: a.id, name: a.name, mime: a.mime, size: a.size, url: a.url };
}

/** contracts/app `SupportMessage`: staff replies are signed "Back of House". */
function presentMessage(m: TicketMessageView) {
  return {
    id: m.id,
    from: m.author.type === 'MEMBER' ? 'ME' : 'SUPPORT',
    author_name: m.author.name,
    body: m.body,
    attachments: m.attachments.map(presentAttachment),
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
  constructor(
    private readonly support: SupportService,
    private readonly attachments: SupportAttachmentsService,
  ) {}

  /** Multipart `file` (PDF, JPEG or PNG, ≤ 10 MB): kept for a day until sent with a ticket or reply. */
  @Post('support/attachments')
  @UseInterceptors(
    FileTooLargeInterceptor,
    FileInterceptor('file', { limits: { fileSize: MAX_DOCUMENT_BYTES, files: 1, fields: 2 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } },
  })
  @ApiCreatedResponse(OK)
  async upload(@CurrentActor() actor: Actor | undefined, @UploadedFile() file: UploadedAttachment | undefined) {
    return presentAttachment(await this.attachments.upload(actor, file));
  }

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

  /** Once the ticket is solved: GOOD or BAD, with an optional comment. */
  @Post('me/support/tickets/:id/rating')
  @HttpCode(200)
  @ApiBody(OBJECT_BODY)
  @ApiOkResponse(OK)
  async rate(@CurrentActor() actor: Actor | undefined, @Param('id') id: string, @Body() body: unknown) {
    return presentTicket(await this.support.rate(actor, id, body));
  }
}
