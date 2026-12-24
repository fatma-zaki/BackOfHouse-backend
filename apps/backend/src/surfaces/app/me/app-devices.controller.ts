import { Body, Controller, Delete, HttpCode, Param, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import type { Actor } from '../../../common/context/actor';
import { CurrentActor } from '../../../common/decorators/current-actor.decorator';
import { DevicesService } from '../../../modules/notifications';

/**
 * Push tokens of the signed-in account's phones (contracts/app /me/devices). Individuals
 * and Company Accounts alike: both receive pushes.
 */
@ApiTags('App me')
@ApiBearerAuth()
@Controller('me')
export class AppDevicesController {
  constructor(private readonly devices: DevicesService) {}

  @Put('devices')
  @HttpCode(204)
  @ApiBody({ schema: { type: 'object' } })
  @ApiNoContentResponse({ description: 'Registered' })
  async register(@CurrentActor() actor: Actor | undefined, @Body() body: unknown): Promise<void> {
    await this.devices.registerFor(actor, body);
  }

  @Delete('devices/:token')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Removed' })
  async remove(@CurrentActor() actor: Actor | undefined, @Param('token') token: string): Promise<void> {
    await this.devices.removeFor(actor, token);
  }
}
