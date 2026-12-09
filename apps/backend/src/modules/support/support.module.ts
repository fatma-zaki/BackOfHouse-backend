import { Module } from '@nestjs/common';
import { AccessModule } from '../access';
import { SupportService } from './services/support.service';

/**
 * Support (execution-plan Phase 7): tickets from members and company accounts, answered
 * by the Back of House team. Depends on access (who can be assigned) and audit. New and
 * assigned tickets reach the admin bell through outbox events.
 */
@Module({
  imports: [AccessModule],
  providers: [SupportService],
  exports: [SupportService],
})
export class SupportModule {}
