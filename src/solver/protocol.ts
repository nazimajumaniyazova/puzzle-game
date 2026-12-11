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

/** Messages from the page to the solver worker. */
export type SolverRequest =
  /** Start building the 4×4 tables now, so they are ready before the first hint. */
  | { readonly type: 'buildTables' }
  /**
   * Solve `state`. The optimal search gets `budgetMs`, then the constructive solver answers.
   * `id` comes back with the answer, so the page can tell an answer to an old request.
   */
  | {
      readonly type: 'solve';
      readonly id: number;
      readonly state: PuzzleState;
      readonly budgetMs: number;
    };

/** Messages from the solver worker to the page: one for each `solve` request. */
export interface SolverResponse {
  readonly id: number;
  readonly solution: Solution;
}
