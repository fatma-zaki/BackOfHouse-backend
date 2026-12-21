import type { JobsService } from '../jobs/jobs.service';
import type { OutboxDispatcher } from '../outbox/outbox-dispatcher';
import { RequestDrivenWorker } from './request-driven-worker';

const result = (claimed: number) => ({ claimed, processed: claimed, retried: 0, failed: 0 });

function setup() {
  const dispatchOnce = jest.fn().mockResolvedValue(result(0));
  const runFrequentOnce = jest.fn().mockResolvedValue(undefined);
  const worker = new RequestDrivenWorker(
    { runFrequentOnce } as unknown as JobsService,
    { dispatchOnce } as unknown as OutboxDispatcher,
  );
  return { worker, dispatchOnce, runFrequentOnce };
}

describe('RequestDrivenWorker', () => {
  it('runs the jobs once a minute and the outbox every time', async () => {
    const { worker, dispatchOnce, runFrequentOnce } = setup();
    await worker.run();
    const first = dispatchOnce.mock.calls.length;
    await worker.run();
    expect(runFrequentOnce).toHaveBeenCalledTimes(1);
    expect(dispatchOnce.mock.calls.length).toBeGreaterThan(first);
  });

  it('goes round again for a request that arrives during a run', async () => {
    const { worker, dispatchOnce } = setup();
    let release: (value: unknown) => void = () => undefined;
    dispatchOnce.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    const first = worker.run();
    const second = worker.run();
    release(result(0));
    await Promise.all([first, second]);
    // First round: before and after the jobs. Second round: once.
    expect(dispatchOnce).toHaveBeenCalledTimes(3);
  });

  it('never rejects', async () => {
    const { worker, dispatchOnce } = setup();
    dispatchOnce.mockRejectedValue(new Error('database unreachable'));
    await expect(worker.run()).resolves.toBeUndefined();
  });
});
