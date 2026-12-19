import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiAcceptedResponse, ApiBearerAuth, ApiBody, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Actor } from '../../../common/context/actor';
import { CurrentActor } from '../../../common/decorators/current-actor.decorator';
import { DataRequestsService, DataRequestView } from '../../../modules/backoffice';

/** contracts/app `DataRequest`. */
function presentDataRequest(r: DataRequestView) {
  return {
    id: r.id,
    type: r.type,
    status: r.status,
    created_at: r.createdAt.toISOString(),
    due_at: r.dueAt.toISOString(),
    completed_at: r.completedAt?.toISOString() ?? null,
    expires_at: r.expiresAt?.toISOString() ?? null,
  };
}

const OK = { description: 'OK', schema: { type: 'object', properties: { data: {} } } };

/**
 * PDPL rights (contracts/app /me/data-requests): a copy of my data, or deleting my account.
 * Individuals and Company Accounts alike: the person behind either has the same rights.
 */
@ApiTags('App me')
@ApiBearerAuth()
@Controller('me')
export class AppDataRequestsController {
  constructor(private readonly requests: DataRequestsService) {}

  @Post('data-requests')
  @HttpCode(202)
  @ApiBody({ schema: { type: 'object' } })
  @ApiAcceptedResponse(OK)
  async create(@CurrentActor() actor: Actor | undefined, @Body() body: unknown) {
    return presentDataRequest(await this.requests.requestForSelf(actor, body));
  }

  @Get('data-requests')
  @ApiOkResponse(OK)
  async list(@CurrentActor() actor: Actor | undefined) {
    return (await this.requests.listForSelf(actor)).map(presentDataRequest);
  }
}
