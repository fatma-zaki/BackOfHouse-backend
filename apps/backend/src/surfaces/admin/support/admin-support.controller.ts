import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import type { Actor } from '../../../common/context/actor';
import { CurrentActor } from '../../../common/decorators/current-actor.decorator';
import { FileTooLargeInterceptor } from '../../../common/interceptors/file-too-large.interceptor';
import { AdminPaginationQueryDto, OffsetPageMeta, Page } from '../../../common/pagination';
import { SupportContextService } from '../../../modules/backoffice';
import { MAX_DOCUMENT_BYTES } from '../../../platform/storage';
import {
  AttachmentView,
  MacroView,
  SUPPORT_CATEGORIES,
  SUPPORT_VIEWS,
  SupportAttachmentsService,
  SupportMacrosService,
  SupportService,
  TicketMessageView,
  TicketView,
  UploadedAttachment,
} from '../../../modules/support';
import { SkipAuditAssert } from '../audit-assert.interceptor';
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
    satisfaction: t.satisfaction
      ? {
          rating: t.satisfaction.rating,
          comment: t.satisfaction.comment,
          rated_at: t.satisfaction.ratedAt.toISOString(),
        }
      : null,
  };
}

/** contracts/admin `Upload` for a ticket file. */
export function presentAttachment(a: AttachmentView) {
  return { id: a.id, url: a.url, mime: a.mime, size: a.size, name: a.name, purpose: 'TICKET_ATTACHMENT' as const };
}

/** contracts/admin `TicketMessage`. */
export function presentTicketMessage(m: TicketMessageView) {
  return {
    id: m.id,
    author: m.author,
    body: m.body,
    internal: m.internal,
    attachments: m.attachments.map(presentAttachment),
    created_at: m.createdAt.toISOString(),
  };
}

/** contracts/admin `SupportMacro`. */
function presentMacro(m: MacroView) {
  return { id: m.id, title: m.title, body: m.body, sort_order: m.sortOrder, updated_at: m.updatedAt.toISOString() };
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
    private readonly attachments: SupportAttachmentsService,
    private readonly macrosService: SupportMacrosService,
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

  /**
   * Multipart `file` (PDF, JPEG or PNG, ≤ 10 MB): stored until it is sent with a reply.
   * Not audited on its own: the reply that sends it is.
   */
  @Post('attachments')
  @RequirePermission('support.reply')
  @SkipAuditAssert()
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

  @Get('macros')
  @RequirePermission('support.reply')
  @ApiOkResponse(OK)
  async macros(@CurrentActor() actor: Actor | undefined) {
    return (await this.macrosService.list(actor)).map(presentMacro);
  }

  @Post('macros')
  @RequirePermission('support.reply')
  @ApiBody(OBJECT_BODY)
  @ApiCreatedResponse(OK)
  async createMacro(@CurrentActor() actor: Actor | undefined, @Body() body: unknown) {
    return presentMacro(await this.macrosService.create(actor, body));
  }

  @Patch('macros/:id')
  @RequirePermission('support.reply')
  @ApiBody(OBJECT_BODY)
  @ApiOkResponse(OK)
  async updateMacro(@CurrentActor() actor: Actor | undefined, @Param('id') id: string, @Body() body: unknown) {
    return presentMacro(await this.macrosService.update(actor, id, body));
  }

  @Delete('macros/:id')
  @RequirePermission('support.reply')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Removed' })
  async removeMacro(@CurrentActor() actor: Actor | undefined, @Param('id') id: string): Promise<void> {
    await this.macrosService.remove(actor, id);
  }
}
