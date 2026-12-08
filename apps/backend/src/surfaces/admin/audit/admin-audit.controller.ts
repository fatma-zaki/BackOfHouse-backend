import { Controller, Get, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import type { Actor } from '../../../common/context/actor';
import { CurrentActor } from '../../../common/decorators/current-actor.decorator';
import { AdminPaginationQueryDto, adminPage } from '../../../common/pagination';
import { AUDIT_CATEGORIES, AuditEntryView, AuditLogService } from '../../../modules/backoffice';
import { RequirePermission } from '../require-permission.decorator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** contracts/admin GET /audit-log query (validated again in the service). */
export class AuditLogQueryDto extends AdminPaginationQueryDto {
  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE)
  from?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE)
  to?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  actor_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  action?: string;

  @ApiPropertyOptional({ enum: AUDIT_CATEGORIES })
  @IsOptional()
  @IsIn(AUDIT_CATEGORIES)
  category?: string;
}

/** contracts/admin `AuditEntry`. */
function presentAuditEntry(e: AuditEntryView) {
  return {
    id: e.id,
    at: e.at.toISOString(),
    actor: {
      ...(e.actor.id ? { id: e.actor.id } : {}),
      name: e.actor.name,
      ...(e.actor.role ? { role: e.actor.role } : {}),
    },
    action: e.action,
    target: e.target,
    details: e.details,
    ip: e.ip,
    user_agent: e.userAgent,
  };
}

/** The append-only audit log, read-only (contracts/admin GET /audit-log). */
@ApiTags('Admin audit')
@ApiCookieAuth('adminSession')
@Controller('audit-log')
export class AdminAuditController {
  constructor(private readonly audit: AuditLogService) {}

  @Get()
  @RequirePermission('audit.view')
  @ApiOkResponse({ description: 'OK', schema: { type: 'object', properties: { data: {}, meta: {} } } })
  async list(@CurrentActor() actor: Actor | undefined, @Query() query: AuditLogQueryDto) {
    const { items, total } = await this.audit.list(actor, query);
    return adminPage(items.map(presentAuditEntry), query, total);
  }
}
