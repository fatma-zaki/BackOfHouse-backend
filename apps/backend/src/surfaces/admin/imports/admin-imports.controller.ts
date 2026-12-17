import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiAcceptedResponse,
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Actor } from '../../../common/context/actor';
import { CurrentActor } from '../../../common/decorators/current-actor.decorator';
import { FileTooLargeInterceptor } from '../../../common/interceptors/file-too-large.interceptor';
import { AdminPaginationQueryDto, adminPage } from '../../../common/pagination';
import {
  ImportJobView,
  ImportsService,
  ImportUploadView,
  MAX_IMPORT_BYTES,
  UploadedImportFile,
} from '../../../modules/imports';
import { SkipAuditAssert } from '../audit-assert.interceptor';
import { RequirePermission } from '../require-permission.decorator';

/** contracts/admin `ImportJob`. */
export function presentImportJob(j: ImportJobView) {
  return {
    id: j.id,
    kind: j.kind,
    file_name: j.fileName,
    status: j.status,
    event_id: j.eventId,
    total_rows: j.totalRows,
    ready_rows: j.readyRows,
    processed_rows: j.processedRows,
    added: j.added,
    skipped: j.skipped,
    preview: j.preview,
    errors: j.errors,
    error_count: j.errorCount,
    error_report_url: j.errorReportUrl,
    created_by: j.createdBy,
    created_at: j.createdAt.toISOString(),
    confirmed_at: j.confirmedAt?.toISOString() ?? null,
    finished_at: j.finishedAt?.toISOString() ?? null,
  };
}

/** contracts/admin `ImportUpload`. */
function presentUpload(u: ImportUploadView) {
  return {
    id: u.id,
    url: u.url,
    mime: 'text/csv',
    size: u.size,
    name: u.name,
    purpose: 'IMPORT_FILE' as const,
    rows: u.rows,
    columns: u.columns,
  };
}

const OK = { description: 'OK', schema: { type: 'object', properties: { data: {}, meta: {} } } };
const OBJECT_BODY = { schema: { type: 'object' } };

/** CSV imports (contracts/admin /imports*). */
@ApiTags('Admin claims & imports')
@ApiCookieAuth('adminSession')
@Controller('imports')
export class AdminImportsController {
  constructor(private readonly imports: ImportsService) {}

  @Get()
  @RequirePermission('imports.run')
  @ApiOkResponse(OK)
  async list(@CurrentActor() actor: Actor | undefined, @Query() query: AdminPaginationQueryDto) {
    const page = await this.imports.list(actor, query);
    return adminPage(page.items.map(presentImportJob), { page: page.page, page_size: page.pageSize }, page.total);
  }

  /** Reading a file is not a change yet: the import that uses it is audited. */
  @Post('uploads')
  @RequirePermission('imports.run')
  @SkipAuditAssert()
  @UseInterceptors(
    FileTooLargeInterceptor,
    FileInterceptor('file', { limits: { fileSize: MAX_IMPORT_BYTES, files: 1, fields: 2 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } },
  })
  @ApiCreatedResponse(OK)
  async upload(@CurrentActor() actor: Actor | undefined, @UploadedFile() file: UploadedImportFile | undefined) {
    return presentUpload(await this.imports.upload(actor, file));
  }

  @Post()
  @HttpCode(202)
  @RequirePermission('imports.run')
  @ApiBody(OBJECT_BODY)
  @ApiAcceptedResponse(OK)
  async start(@CurrentActor() actor: Actor | undefined, @Body() body: unknown) {
    return presentImportJob(await this.imports.start(actor, body));
  }

  @Get('templates/:kind')
  @RequirePermission('imports.run')
  @ApiOkResponse(OK)
  template(@CurrentActor() actor: Actor | undefined, @Param('kind') kind: string) {
    const template = this.imports.template(actor, kind);
    return { url: template.url, file_name: template.fileName };
  }

  @Get(':id')
  @RequirePermission('imports.run')
  @ApiOkResponse(OK)
  async get(@CurrentActor() actor: Actor | undefined, @Param('id') id: string) {
    return presentImportJob(await this.imports.get(actor, id));
  }

  @Post(':id/confirm')
  @HttpCode(202)
  @RequirePermission('imports.run')
  @ApiAcceptedResponse(OK)
  async confirm(@CurrentActor() actor: Actor | undefined, @Param('id') id: string) {
    return presentImportJob(await this.imports.confirm(actor, id));
  }
}
