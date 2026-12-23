import { expect, it } from 'vitest';
import { JobCancelled, JobQueue } from './jobQueue';

it('chạy lần lượt, việc lỗi không chặn việc sau, việc đang chờ thì bỏ được', async () => {
  const queue = new JobQueue();
  const order: string[] = [];
  let fail: () => void = () => undefined;
  const first = queue.add({ kind: 'move', itemIds: ['a'], run: () => new Promise((_resolve, reject) => { fail = () => { reject(new Error('lỗi')); }; }) });
  const second = queue.add({ kind: 'trash', itemIds: ['b'], run: () => { order.push('second'); return Promise.resolve(2); } });
  const third = queue.add({ kind: 'trash', itemIds: ['c'], run: () => { order.push('third'); return Promise.resolve(3); } });
  expect(queue.snapshot().map((job) => job.running)).toEqual([true, false, false]);

  const [running, , last] = queue.snapshot();
  queue.cancel(running?.id ?? 0);
  queue.cancel(last?.id ?? 0);
  await expect(third).rejects.toBeInstanceOf(JobCancelled);
  expect(queue.snapshot()).toHaveLength(2);

  fail();
  await expect(first).rejects.toThrow('lỗi');
  await expect(second).resolves.toBe(2);
  expect(order).toEqual(['second']);
});
