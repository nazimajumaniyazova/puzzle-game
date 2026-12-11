// The only impure file of the solver: it owns the clock for the search budget and the message
// loop. Everything it calls is pure and tested on its own.
import type { PatternDatabase } from './patterns';
import { FOUR_BY_FOUR_GROUPS, patternDatabaseSteps } from './patterns';
import type { Solution, SolverRequest, SolverResponse } from './protocol';
import { solve } from './strategy';

/**
 * Before a request that waits for the tables is queued, a search this short is tried without
 * them: it proves the optimum of an easy board at once, such as a game won in a few moves.
 */
const QUICK_TRY_MS = 100;

let tables: PatternDatabase | undefined;
let building: Generator<void, PatternDatabase> | undefined;
/** Requests that wait for the tables; answered when the build ends. */
const waiting: SolverRequest[] = [];

function solveWithin(request: SolverRequest, budgetMs: number): Solution {
  const deadline = performance.now() + budgetMs;
  const shouldStop = (): boolean => performance.now() > deadline;
  // Until the tables are ready, 4×4 searches with linear conflict alone (ADR-0004).
  const options = tables === undefined ? { shouldStop } : { shouldStop, patterns: tables };
  return solve(request.state, options);
}

function reply(request: SolverRequest, solution: Solution): void {
  postMessage({ id: request.id, solution } satisfies SolverResponse);
}

/**
 * Runs one layer of the table build, then lets queued messages through, so a request waits for
 * at most one layer (a fraction of a second) instead of the whole build.
 */
function buildStep(): void {
  if (building === undefined) return;
  const step = building.next();
  if (step.done !== true) {
    setTimeout(buildStep, 0);
    return;
  }
  tables = step.value;
  building = undefined;
  for (const request of waiting.splice(0)) reply(request, solveWithin(request, request.budgetMs));
}

addEventListener('message', (event: MessageEvent<SolverRequest>) => {
  const request = event.data;
  const { rows, cols } = request.state;
  if (rows !== 4 || cols !== 4 || tables !== undefined) {
    reply(request, solveWithin(request, request.budgetMs));
    return;
  }
  if (building === undefined) {
    building = patternDatabaseSteps(4, 4, FOUR_BY_FOUR_GROUPS);
    setTimeout(buildStep, 0);
  }
  if (!request.waitForTables) {
    reply(request, solveWithin(request, request.budgetMs));
    return;
  }
  const quick = solveWithin(request, QUICK_TRY_MS);
  if (quick.status === 'unsolvable' || quick.optimal) reply(request, quick);
  else waiting.push(request);
});
