import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBody,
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
import { AdminPaginationQueryDto, adminPage } from '../../../common/pagination';
import { ExportsService, ExportView, ScheduledExportView } from '../../../modules/backoffice';
import { RequirePermission } from '../require-permission.decorator';

export class ExportsQueryDto extends AdminPaginationQueryDto {
  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @IsIn(['true', 'false'])
  mine?: string;
}

/** contracts/admin `Export`. */
export function presentExport(e: ExportView) {
  return {
    id: e.id,
    dataset: e.dataset,
    format: e.format,
    status: e.status,
    from: e.from,
    to: e.to,
    row_count: e.rowCount,
    size_bytes: e.sizeBytes,
    columns: e.columns,
    personal_data_included: e.personalDataIncluded,
    requested_by: e.requestedBy,
    scheduled_export_id: e.scheduledExportId,
    created_at: e.createdAt.toISOString(),
    ready_at: e.readyAt?.toISOString() ?? null,
    expires_at: e.expiresAt?.toISOString() ?? null,
    error: e.error,
  };
}

/** contracts/admin `ScheduledExport`. */
export function presentScheduledExport(s: ScheduledExportView) {
  return {
    id: s.id,
    name: s.name,
    export: s.export,
    schedule: {
      frequency: s.schedule.frequency,
      day_of_week: s.schedule.dayOfWeek,
      day_of_month: s.schedule.dayOfMonth,
      time: s.schedule.time,
    },
    recipients: s.recipients,
    enabled: s.enabled,
    last_run_at: s.lastRunAt?.toISOString() ?? null,
    next_run_at: s.nextRunAt?.toISOString() ?? null,
    owner: s.owner,
  };
}

const OK = { description: 'OK', schema: { type: 'object', properties: { data: {}, meta: {} } } };
const OBJECT_BODY = { schema: { type: 'object' } };

/** Exports and scheduled exports (contracts/admin /exports*, /scheduled-exports*). */
@ApiTags('Admin reports')
@ApiCookieAuth('adminSession')
@Controller()
export class AdminExportsController {
  constructor(private readonly exports: ExportsService) {}

  @Get('exports')
  @RequirePermission('exports.create')
  @ApiOkResponse(OK)
  async list(@CurrentActor() actor: Actor | undefined, @Query() query: ExportsQueryDto) {
    const page = await this.exports.list(actor, query);
    return adminPage(page.items.map(presentExport), { page: page.page, page_size: page.pageSize }, page.total);
  }

  @Post('exports')
  @HttpCode(202)
  @RequirePermission('exports.create')
  @ApiBody(OBJECT_BODY)
  @ApiAcceptedResponse(OK)
  async create(@CurrentActor() actor: Actor | undefined, @Body() body: unknown) {
    return presentExport(await this.exports.create(actor, body));
  }

  @Get('exports/:id')
  @RequirePermission('exports.create')
  @ApiOkResponse(OK)
  async get(@CurrentActor() actor: Actor | undefined, @Param('id') id: string) {
    return presentExport(await this.exports.get(actor, id));
  }

  /** A 5-minute signed link; the download is audited (export.download). */
  @Get('exports/:id/download')
  @RequirePermission('exports.create')
  @ApiOkResponse(OK)
  async download(@CurrentActor() actor: Actor | undefined, @Param('id') id: string) {
    const file = await this.exports.download(actor, id);
    return { url: file.url, file_name: file.fileName };
  }

  @Get('scheduled-exports')
  @RequirePermission('exports.schedule')
  @ApiOkResponse(OK)
  async scheduled(@CurrentActor() actor: Actor | undefined) {
    return (await this.exports.listScheduled(actor)).map(presentScheduledExport);
  }

  @Post('scheduled-exports')
  @RequirePermission('exports.schedule')
  @ApiBody(OBJECT_BODY)
  @ApiCreatedResponse(OK)
  async createScheduled(@CurrentActor() actor: Actor | undefined, @Body() body: unknown) {
    return presentScheduledExport(await this.exports.createScheduled(actor, body));
  }

  @Patch('scheduled-exports/:id')
  @RequirePermission('exports.schedule')
  @ApiBody(OBJECT_BODY)
  @ApiOkResponse(OK)
  async updateScheduled(@CurrentActor() actor: Actor | undefined, @Param('id') id: string, @Body() body: unknown) {
    return presentScheduledExport(await this.exports.updateScheduled(actor, id, body));
  }

  @Delete('scheduled-exports/:id')
  @RequirePermission('exports.schedule')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Removed' })
  async removeScheduled(@CurrentActor() actor: Actor | undefined, @Param('id') id: string): Promise<void> {
    await this.exports.removeScheduled(actor, id);
  }
}
