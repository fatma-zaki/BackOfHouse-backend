import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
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
import { CatalogItemView, ReportsService } from '../../../modules/backoffice';
import { presentSavedReport } from '../dashboards/dashboard-presenters';
import { DashboardRangeQueryDto } from '../dashboards/dashboard-presenters';
import { RequirePermission } from '../require-permission.decorator';

function presentCatalogItem(c: CatalogItemView) {
  return {
    dataset: c.dataset,
    title: c.title,
    description: c.description,
    row_count: c.rowCount,
    formats: c.formats,
    columns: c.columns.map((column) => ({
      key: column.key,
      label: column.label,
      personal_data: column.personalData,
      locked: column.locked,
    })),
  };
}

const OK = { description: 'OK', schema: { type: 'object', properties: { data: {} } } };
const OBJECT_BODY = { schema: { type: 'object' } };

/** The reports catalog and saved reports (contracts/admin /reports/catalog, /saved-reports*). */
@ApiTags('Admin reports')
@ApiCookieAuth('adminSession')
@Controller()
export class AdminReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('reports/catalog')
  @RequirePermission('exports.create')
  @ApiOkResponse(OK)
  async catalog(@CurrentActor() actor: Actor | undefined, @Query() query: DashboardRangeQueryDto) {
    const { items } = await this.reports.catalog(actor, query);
    return items.map(presentCatalogItem);
  }

  @Get('saved-reports')
  @RequirePermission('analytics.view')
  @ApiOkResponse(OK)
  async saved(@CurrentActor() actor: Actor | undefined) {
    return (await this.reports.savedReports(actor)).map(presentSavedReport);
  }

  @Post('saved-reports')
  @RequirePermission('analytics.view')
  @ApiBody(OBJECT_BODY)
  @ApiCreatedResponse(OK)
  async save(@CurrentActor() actor: Actor | undefined, @Body() body: unknown) {
    return presentSavedReport(await this.reports.saveReport(actor, body));
  }

  @Delete('saved-reports/:id')
  @RequirePermission('analytics.view')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Removed' })
  async remove(@CurrentActor() actor: Actor | undefined, @Param('id') id: string): Promise<void> {
    await this.reports.removeSavedReport(actor, id);
  }
}
