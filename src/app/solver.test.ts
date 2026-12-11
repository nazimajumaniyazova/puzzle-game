import { describe, expect, it } from 'vitest';

import { createSolved } from '../core/index';
import type { SolverRequest, SolverResponse } from '../solver/protocol';
import type { WorkerEvents } from './solver';
import { createSolverClient } from './solver';

/** A stand-in for the Web Worker: records what it was sent and answers when the test says. */
interface FakeWorker {
  readonly posted: SolverRequest[];
  terminated: boolean;
  answer(response: SolverResponse): void;
  fail(): void;
}

const setup = () => {
  const workers: FakeWorker[] = [];
  const client = createSolverClient((events: WorkerEvents) => {
    const worker: FakeWorker = {
      posted: [],
      terminated: false,
      answer: events.answer,
      fail: events.fail,
    };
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
const solution = { status: 'solved', moves: [15], optimal: true } as const;

describe('createSolverClient', () => {
  it('starts no worker until it is needed', () => {
    const { workers } = setup();
    expect(workers).toHaveLength(0);
  });

  it('asks the worker to build the tables once', () => {
    const { client, workers } = setup();
    client.buildTables();
    client.buildTables();
    expect(workers).toHaveLength(1);
    expect(workers[0]?.posted).toEqual([{ type: 'buildTables' }]);
  });

  it('sends a board with a request id and resolves with the answer to that id', async () => {
    const { client, workers } = setup();
    const answer = client.solve(board, 500);
    expect(workers[0]?.posted).toEqual([{ type: 'solve', id: 1, state: board, budgetMs: 500 }]);
    workers[0]?.answer({ id: 1, solution });
    await expect(answer).resolves.toEqual(solution);
  });

  it('drops an answer to an older request once a newer one is sent', async () => {
    const { client, workers } = setup();
    const first = client.solve(board, 500);
    const second = client.solve(board, 500);
    await expect(first).resolves.toEqual({ status: 'stale' });
    workers[0]?.answer({ id: 1, solution: { status: 'unsolvable' } });
    workers[0]?.answer({ id: 2, solution });
    await expect(second).resolves.toEqual(solution);
  });

  it('cancels a running search by ending the worker; the next request starts a new one', async () => {
    const { client, workers } = setup();
    const answer = client.solve(board, 500);
    client.cancel();
    await expect(answer).resolves.toEqual({ status: 'stale' });
    expect(workers[0]?.terminated).toBe(true);
    const next = client.solve(board, 500);
    expect(workers).toHaveLength(2);
    workers[1]?.answer({ id: 2, solution });
    await expect(next).resolves.toEqual(solution);
  });

  it('keeps an idle worker, and its tables, on cancel', () => {
    const { client, workers } = setup();
    client.buildTables();
    client.cancel();
    expect(workers[0]?.terminated).toBe(false);
  });

  it('builds the tables again in a new worker after a cancel', () => {
    const { client, workers } = setup();
    client.buildTables();
    void client.solve(board, 500);
    client.cancel();
    client.buildTables();
    expect(workers[1]?.posted).toEqual([{ type: 'buildTables' }]);
  });

  it('answers "unavailable" from then on when the worker cannot run', async () => {
    const { client, workers } = setup();
    const answer = client.solve(board, 500);
    workers[0]?.fail();
    await expect(answer).resolves.toEqual({ status: 'unavailable' });
    await expect(client.solve(board, 500)).resolves.toEqual({ status: 'unavailable' });
    client.buildTables();
    expect(workers).toHaveLength(1);
  });
});
