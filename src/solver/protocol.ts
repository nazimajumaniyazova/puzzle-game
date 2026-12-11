import type { PuzzleState, Tile } from '../core/index';

/** A solution for the board that was sent, or the news that it has none. */
export type Solution =
  | {
      readonly status: 'solved';
      readonly moves: readonly Tile[];
      /** False when the optimal search ran out of time and the constructive solver answered. */
      readonly optimal: boolean;
    }
  | { readonly status: 'unsolvable' };

/**
 * Messages from the page to the solver worker: solve `state`, giving the optimal search
 * `budgetMs`, then let the constructive solver answer. `id` comes back with the answer.
 */
export interface SolverRequest {
  readonly type: 'solve';
  readonly id: number;
  readonly state: PuzzleState;
  readonly budgetMs: number;
  /**
   * On 4×4, wait until the pattern tables are built before searching. For the optimum of the
   * starting board, which nobody waits for; a hint answers at once with what the worker has.
   */
  readonly waitForTables: boolean;
}

/** Messages from the solver worker to the page: one for each `solve` request. */
export interface SolverResponse {
  readonly id: number;
  readonly solution: Solution;
}
