import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiAcceptedResponse, ApiBody, ApiCookieAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Actor } from '../../../common/context/actor';
import { CurrentActor } from '../../../common/decorators/current-actor.decorator';
import { DataRequestsService, DataRequestView } from '../../../modules/backoffice';
import { RequirePermission } from '../require-permission.decorator';

/** contracts/admin `DataRequest`. */
export function presentDataRequest(r: DataRequestView) {
  return {
    id: r.id,
    type: r.type,
    status: r.status,
    requested_by: r.requestedBy,
    created_at: r.createdAt.toISOString(),
    due_at: r.dueAt.toISOString(),
    completed_at: r.completedAt?.toISOString() ?? null,
    expires_at: r.expiresAt?.toISOString() ?? null,
  };
}

const OK = { description: 'OK', schema: { type: 'object', properties: { data: {} } } };

/** PDPL data requests on a member's behalf (contracts/admin /users/{id}/data-requests). */
@ApiTags('Admin users')
@ApiCookieAuth('adminSession')
@Controller('users')
export class AdminDataRequestsController {
  constructor(private readonly requests: DataRequestsService) {}

  @Post(':id/data-requests')
  @HttpCode(202)
  @RequirePermission('users.data_requests')
  @ApiBody({ schema: { type: 'object' } })
  @ApiAcceptedResponse(OK)
  async create(@CurrentActor() actor: Actor | undefined, @Param('id') id: string, @Body() body: unknown) {
    const request = await this.requests.requestByStaff(actor, id, body);
    return { job_id: request.id, status: request.status === 'PROCESSING' ? 'PROCESSING' : 'QUEUED' };
  }

  @Get(':id/data-requests')
  @RequirePermission('users.data_requests')
  @ApiOkResponse(OK)
  async list(@CurrentActor() actor: Actor | undefined, @Param('id') id: string) {
    return (await this.requests.listByStaff(actor, id)).map(presentDataRequest);
  }
}
