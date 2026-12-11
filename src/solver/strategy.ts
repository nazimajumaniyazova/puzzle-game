import type { PuzzleState } from '../core/index';
import { solveConstructive } from './constructive';
import type { SearchOptions } from './ida';
import { solveOptimal } from './ida';
import type { Solution } from './protocol';

/**
 * The largest board the optimal search is tried on. On 5×5 and larger it rarely finishes in a
 * budget a player would wait for, so the constructive solver answers at once (ADR-0004).
 */
const MAX_OPTIMAL_CELLS = 16;

/**
 * Which solver answers, per ADR-0004: the optimal search on boards up to 4×4, with the pattern
 * tables when they are given; if it is stopped, or the board is larger, the constructive solver.
 */
export function solve(state: PuzzleState, options: SearchOptions = {}): Solution {
  if (state.rows * state.cols <= MAX_OPTIMAL_CELLS) {
    const result = solveOptimal(state, options);
    if (result.status === 'solved') return { ...result, optimal: true };
    if (result.status === 'unsolvable') return result;
  }
  const result = solveConstructive(state);
  return result.status === 'solved' ? { ...result, optimal: false } : result;
}
