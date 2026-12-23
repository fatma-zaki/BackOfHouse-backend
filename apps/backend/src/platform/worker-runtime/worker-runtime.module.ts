import { Module } from '@nestjs/common';
import { JobsModule } from '../jobs/jobs.module';
import { IdempotencyModule } from '../idempotency/idempotency.module';
import { RequestDrivenWorker } from './request-driven-worker';
import { WorkerLifecycle } from './worker-lifecycle';

@Module({
  imports: [JobsModule, IdempotencyModule],
  providers: [WorkerLifecycle, RequestDrivenWorker],
  exports: [RequestDrivenWorker],
})
export class WorkerRuntimeModule {}
