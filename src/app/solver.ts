import type { PuzzleState } from '../core/index';
import type { Solution, SolverRequest, SolverResponse } from '../solver/protocol';

/**
 * What a request ends with: the worker's solution, `stale` when a newer request or a cancel
 * replaced it, or `unavailable` when the worker cannot run in this browser.
 */
type SolverAnswer = Solution | { readonly status: 'stale' } | { readonly status: 'unavailable' };

export interface WorkerEvents {
  readonly answer: (response: SolverResponse) => void;
  /** The worker failed to load or crashed. */
  readonly fail: () => void;
}

interface WorkerHandle {
  post(request: SolverRequest): void;
  terminate(): void;
}

interface SolverClient {
  /** Starts the worker building the 4×4 tables, if this worker has not been asked yet. */
  buildTables(): void;
  /** Solves `state`, giving the optimal search `budgetMs`. */
  solve(state: PuzzleState, budgetMs: number): Promise<SolverAnswer>;
  /** Stops a running search by ending the worker; an idle worker keeps its tables. */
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
 * The page's side of the solver worker. The worker starts on first use, not with the page. Only
 * the latest request is answered: the worker handles messages one at a time, so an older
 * request's answer can arrive after a newer request was sent, and its id gives it away.
 */
export function createSolverClient(spawn = spawnWorker): SolverClient {
  let worker: WorkerHandle | undefined;
  let tablesAsked = false;
  let failed = false;
  let lastId = 0;
  let pending:
    { readonly id: number; readonly resolve: (answer: SolverAnswer) => void } | undefined;

  const settle = (answer: SolverAnswer): void => {
    const request = pending;
    pending = undefined;
    request?.resolve(answer);
  };
  const stop = (): void => {
    worker?.terminate();
    worker = undefined;
    tablesAsked = false;
  };
  const start = (): WorkerHandle =>
    (worker ??= spawn({
      answer(response) {
        if (response.id === pending?.id) settle(response.solution);
      },
      fail() {
        failed = true;
        stop();
        settle({ status: 'unavailable' });
      },
    }));

  return {
    buildTables() {
      if (failed || tablesAsked) return;
      tablesAsked = true;
      start().post({ type: 'buildTables' });
    },
    solve(state, budgetMs) {
      if (failed) return Promise.resolve({ status: 'unavailable' });
      settle({ status: 'stale' });
      const id = ++lastId;
      const answer = new Promise<SolverAnswer>((resolve) => {
        pending = { id, resolve };
      });
      start().post({ type: 'solve', id, state, budgetMs });
      return answer;
    },
    cancel() {
      if (pending === undefined) return;
      stop();
      settle({ status: 'stale' });
    },
  };
}
