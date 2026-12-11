// The only impure file of the solver: it owns the clock for the search budget and the message
// loop. Everything it calls is pure and tested on its own.
import type { PatternDatabase } from './patterns';
import { FOUR_BY_FOUR_GROUPS, patternDatabaseSteps } from './patterns';
import type { SolverRequest, SolverResponse } from './protocol';
import { solve } from './strategy';

let tables: PatternDatabase | undefined;
let building: Generator<void, PatternDatabase> | undefined;

/**
 * Runs one layer of the table build, then lets queued messages through, so a request waits for
 * at most one layer (a fraction of a second) instead of the whole build.
 */
function buildStep(): void {
  if (building === undefined) return;
  const step = building.next();
  if (step.done === true) {
    tables = step.value;
    building = undefined;
  } else {
    setTimeout(buildStep, 0);
  }
}

function buildTables(): void {
  if (tables !== undefined || building !== undefined) return;
  building = patternDatabaseSteps(4, 4, FOUR_BY_FOUR_GROUPS);
  setTimeout(buildStep, 0);
}

addEventListener('message', (event: MessageEvent<SolverRequest>) => {
  const request = event.data;
  switch (request.type) {
    case 'buildTables':
      buildTables();
      break;
    case 'solve': {
      const { id, state, budgetMs } = request;
      if (state.rows === 4 && state.cols === 4) buildTables();
      const deadline = performance.now() + budgetMs;
      const shouldStop = (): boolean => performance.now() > deadline;
      // Until the tables are ready, 4×4 searches with linear conflict alone (ADR-0004).
      const solution = solve(
        state,
        tables === undefined ? { shouldStop } : { shouldStop, patterns: tables },
      );
      postMessage({ id, solution } satisfies SolverResponse);
      break;
    }
  }
});
