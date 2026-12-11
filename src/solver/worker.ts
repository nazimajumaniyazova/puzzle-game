// The only impure file of the solver: it owns the clock for the search budget and the message
// loop. Everything it calls is pure and tested on its own.
import type { PatternDatabase } from './patterns';
import { FOUR_BY_FOUR_GROUPS, patternDatabaseSteps } from './patterns';
import type { SolverRequest, SolverResponse } from './protocol';
import { solve } from './strategy';

let tables: PatternDatabase | undefined;
let building: Generator<void, PatternDatabase> | undefined;
/** Requests that wait for the tables; answered when the build ends. */
const waiting: SolverRequest[] = [];

function answer({ id, state, budgetMs }: SolverRequest): void {
  const deadline = performance.now() + budgetMs;
  const shouldStop = (): boolean => performance.now() > deadline;
  // Until the tables are ready, 4×4 searches with linear conflict alone (ADR-0004).
  const options = tables === undefined ? { shouldStop } : { shouldStop, patterns: tables };
  postMessage({ id, solution: solve(state, options) } satisfies SolverResponse);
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
  for (const request of waiting.splice(0)) answer(request);
}

addEventListener('message', (event: MessageEvent<SolverRequest>) => {
  const request = event.data;
  const { rows, cols } = request.state;
  if (rows !== 4 || cols !== 4 || tables !== undefined) {
    answer(request);
    return;
  }
  if (building === undefined) {
    building = patternDatabaseSteps(4, 4, FOUR_BY_FOUR_GROUPS);
    setTimeout(buildStep, 0);
  }
  if (request.waitForTables) waiting.push(request);
  else answer(request);
});
