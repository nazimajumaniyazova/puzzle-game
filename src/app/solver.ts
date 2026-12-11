import type { PuzzleState } from '../core/index';
import type { Solution, SolverRequest, SolverResponse } from '../solver/protocol';

/**
 * What a request ends with: the worker's solution, `stale` when it was cancelled, or
 * `unavailable` when the worker cannot run in this browser.
 */
export type SolverAnswer =
  Solution | { readonly status: 'stale' } | { readonly status: 'unavailable' };

export interface WorkerEvents {
  readonly answer: (response: SolverResponse) => void;
  /** The worker failed to load or crashed. */
  readonly fail: () => void;
}

interface WorkerHandle {
  post(request: SolverRequest): void;
  terminate(): void;
}

interface SolveOptions {
  /** Time for the optimal search before the constructive solver answers. */
  readonly budgetMs: number;
  /** On 4×4, wait for the pattern tables first: for answers nobody is waiting for. */
  readonly waitForTables: boolean;
}

export interface SolverClient {
  solve(state: PuzzleState, options: SolveOptions): Promise<SolverAnswer>;
  /** Stops running searches by ending the worker; an idle worker keeps its tables. */
  cancel(): void;
}

const spawnWorker = (events: WorkerEvents): WorkerHandle => {
  // Vite finds this exact form, new Worker(new URL(…, import.meta.url)), and bundles the worker
  // as its own file from the same origin, which `worker-src 'self'` allows.
  const worker = new Worker(new URL('../solver/worker.ts', import.meta.url), { type: 'module' });
  worker.addEventListener('message', (event: MessageEvent<SolverResponse>) => {
    events.answer(event.data);
  });
  worker.addEventListener('error', () => {
    events.fail();
  });
  return {
    post(request) {
      worker.postMessage(request);
    },
    terminate() {
      worker.terminate();
    },
  };
};

/**
 * The page's side of the solver worker. The worker starts with the first request, not with the
 * page. Each request has an id, and its answer settles only that request; answers to requests
 * that were cancelled are dropped. Whether an answer still fits the board on screen is for the
 * caller to check.
 */
export function createSolverClient(spawn = spawnWorker): SolverClient {
  let worker: WorkerHandle | undefined;
  let failed = false;
  let lastId = 0;
  const pending = new Map<number, (answer: SolverAnswer) => void>();

  const settleAll = (answer: SolverAnswer): void => {
    for (const resolve of pending.values()) resolve(answer);
    pending.clear();
  };
  const stop = (): void => {
    worker?.terminate();
    worker = undefined;
  };
  const start = (): WorkerHandle =>
    (worker ??= spawn({
      answer({ id, solution }) {
        pending.get(id)?.(solution);
        pending.delete(id);
      },
      fail() {
        failed = true;
        stop();
        settleAll({ status: 'unavailable' });
      },
    }));

  return {
    solve(state, { budgetMs, waitForTables }) {
      if (failed) return Promise.resolve({ status: 'unavailable' });
      const id = ++lastId;
      const answer = new Promise<SolverAnswer>((resolve) => {
        pending.set(id, resolve);
      });
      start().post({ type: 'solve', id, state, budgetMs, waitForTables });
      return answer;
    },
    cancel() {
      if (pending.size === 0) return;
      stop();
      settleAll({ status: 'stale' });
    },
  };
}
