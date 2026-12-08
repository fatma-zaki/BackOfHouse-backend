import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiNoContentResponse, ApiOkResponse, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import type { Actor } from '../../../common/context/actor';
import { RequestContext } from '../../../common/context/request-context';
import { CurrentActor } from '../../../common/decorators/current-actor.decorator';
import { CursorPageMeta, Page } from '../../../common/pagination';
import { SkipAuditAssert } from '../audit-assert.interceptor';
import { StaffBellService, StaffNotificationView } from '../../../modules/notifications';

/** contracts/admin GET /notifications query. */
export class AdminNotificationsQueryDto {
  @ApiPropertyOptional({ description: 'Opaque cursor from meta.next_cursor' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  cursor?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20;
}

function presentStaffNotification(n: StaffNotificationView) {
  return {
    id: n.id,
    type: n.type,
    title: n.title,
    body: n.body,
    data: n.data,
    read_at: n.readAt?.toISOString() ?? null,
    created_at: n.createdAt.toISOString(),
  };
}

/** The admin bell (contracts/admin GET /notifications): the signed-in staff member's own items. */
@ApiTags('Admin dashboards')
@ApiCookieAuth('adminSession')
@Controller('notifications')
export class AdminNotificationsController {
  constructor(private readonly bell: StaffBellService) {}

  @Get()
  @ApiOkResponse({ description: 'OK', schema: { type: 'object', properties: { data: {}, meta: {} } } })
  async list(@CurrentActor() actor: Actor | undefined, @Query() query: AdminNotificationsQueryDto) {
    const { items, nextCursor } = await this.bell.list(actor, query, RequestContext.locale());
    return new Page<ReturnType<typeof presentStaffNotification>, CursorPageMeta>(items.map(presentStaffNotification), {
      next_cursor: nextCursor,
      has_more: nextCursor !== null,
    });
  }

  // Read state is the staff member's own view of their bell, not a business action: not audited.
  // Declared before ':id/read' so the literal path wins.
  @Post('read-all')
  @SkipAuditAssert()
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Done' })
  async markAllRead(@CurrentActor() actor: Actor | undefined): Promise<void> {
    await this.bell.markAllRead(actor);
  }

  @Post(':id/read')
  @SkipAuditAssert()
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Done' })
  async markRead(@CurrentActor() actor: Actor | undefined, @Param('id') id: string): Promise<void> {
    await this.bell.markRead(actor, id);
  }
}
