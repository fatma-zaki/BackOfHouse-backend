import { Injectable, Logger } from '@nestjs/common';
import { JobsService } from '../jobs/jobs.service';
import { OutboxDispatcher } from '../outbox/outbox-dispatcher';

/** Frequent jobs run at most this often per process. */
export const JOBS_INTERVAL_MS = 60_000;
/** Passes over the outbox per run: handlers may emit further events. */
const MAX_OUTBOX_PASSES = 5;

/**
 * Background work for hosts without a permanent process (src/vercel.ts): drains the
 * outbox after a request and, at most once a minute, runs the frequent jobs. Nothing
 * runs while there is no traffic; overdue work is picked up by the next request.
 */
@Injectable()
export class RequestDrivenWorker {
  private readonly logger = new Logger(RequestDrivenWorker.name);
  private current: Promise<void> | null = null;
  private again = false;
  private lastJobsAt = 0;

  constructor(
    private readonly jobs: JobsService,
    private readonly dispatcher: OutboxDispatcher,
  ) {}

  /** Never rejects. A call during a run makes that run go round once more. */
  run(): Promise<void> {
    if (this.current) {
      this.again = true;
      return this.current;
    }
    this.current = this.loop().finally(() => {
      this.current = null;
    });
    return this.current;
  }

  private async loop(): Promise<void> {
    do {
      this.again = false;
      try {
        await this.drainOutbox();
        if (Date.now() - this.lastJobsAt >= JOBS_INTERVAL_MS) {
          this.lastJobsAt = Date.now();
          await this.jobs.runFrequentOnce();
          await this.drainOutbox();
        }
      } catch (error) {
        this.logger.error({ err: error }, 'Background run failed');
      }
    } while (this.again);
  }

  private async drainOutbox(): Promise<void> {
    for (let pass = 0; pass < MAX_OUTBOX_PASSES; pass += 1) {
      if ((await this.dispatcher.dispatchOnce()).claimed === 0) return;
    }
  }
}
