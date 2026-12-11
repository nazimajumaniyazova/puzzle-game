import { describe, expect, it } from 'vitest';

import { createSolved } from '../core/index';
import type { SolverRequest, SolverResponse } from '../solver/protocol';
import type { WorkerEvents } from './solver';
import { createSolverClient } from './solver';

/** A stand-in for the Web Worker: records what it was sent and answers when the test says. */
interface FakeWorker {
  readonly posted: SolverRequest[];
  terminated: boolean;
  readonly events: WorkerEvents;
}

const setup = () => {
  const workers: FakeWorker[] = [];
  const client = createSolverClient((events) => {
    const worker: FakeWorker = { posted: [], terminated: false, events };
    workers.push(worker);
    return {
      post(request) {
        worker.posted.push(request);
      },
      terminate() {
        worker.terminated = true;
      },
    };
  });
  return { client, workers };
};

const board = createSolved(4);
const hint = { budgetMs: 500, waitForTables: false };
const solution = { status: 'solved', moves: [15], optimal: true } as const;
const answer = (worker: FakeWorker | undefined, response: SolverResponse): void => {
  worker?.events.answer(response);
};

describe('createSolverClient', () => {
  it('starts no worker until the first request', () => {
    const { client, workers } = setup();
    expect(workers).toHaveLength(0);
    void client.solve(board, hint);
    expect(workers).toHaveLength(1);
  });

  it('sends each request with its own id and resolves it with the answer to that id', async () => {
    const { client, workers } = setup();
    const optimum = client.solve(board, { budgetMs: 10_000, waitForTables: true });
    const quick = client.solve(board, hint);
    expect(workers[0]?.posted).toEqual([
      { type: 'solve', id: 1, state: board, budgetMs: 10_000, waitForTables: true },
      { type: 'solve', id: 2, state: board, budgetMs: 500, waitForTables: false },
    ]);
    answer(workers[0], { id: 2, solution });
    answer(workers[0], { id: 1, solution: { status: 'unsolvable' } });
    await expect(quick).resolves.toEqual(solution);
    await expect(optimum).resolves.toEqual({ status: 'unsolvable' });
  });

  it('drops answers to requests it no longer waits for', () => {
    const { workers } = setup();
    expect(() => {
      answer(workers[0], { id: 7, solution });
    }).not.toThrow();
  });

  it('cancels running searches by ending the worker; the next request starts a new one', async () => {
    const { client, workers } = setup();
    const first = client.solve(board, hint);
    client.cancel();
    await expect(first).resolves.toEqual({ status: 'stale' });
    expect(workers[0]?.terminated).toBe(true);
    answer(workers[0], { id: 1, solution });
    const next = client.solve(board, hint);
    expect(workers).toHaveLength(2);
    answer(workers[1], { id: 2, solution });
    await expect(next).resolves.toEqual(solution);
  });

  it('keeps an idle worker, and its tables, on cancel', async () => {
    const { client, workers } = setup();
    const done = client.solve(board, hint);
    answer(workers[0], { id: 1, solution });
    await done;
    client.cancel();
    expect(workers[0]?.terminated).toBe(false);
  });

  it('answers "unavailable" from then on when the worker cannot run', async () => {
    const { client, workers } = setup();
    const pending = client.solve(board, hint);
    workers[0]?.events.fail();
    await expect(pending).resolves.toEqual({ status: 'unavailable' });
    await expect(client.solve(board, hint)).resolves.toEqual({ status: 'unavailable' });
    expect(workers).toHaveLength(1);
  });
});
