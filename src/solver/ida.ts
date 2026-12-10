import type { PuzzleState, Tile } from '../core/index';
import { isSolvable } from '../core/index';
import { neighborTable } from './grid';
import { conflictEstimator, read } from './heuristics';
import type { PatternDatabase } from './patterns';
import { patternEstimator } from './patterns';

/** The outcome of an optimal search. `moves` are tiles to move one step each, in order. */
export type OptimalResult =
  | { readonly status: 'solved'; readonly moves: readonly Tile[] }
  /** The search was asked to stop; the optimum is at least `lowerBound` moves. */
  | { readonly status: 'stopped'; readonly lowerBound: number }
  | { readonly status: 'unsolvable' };

export interface SearchOptions {
  /**
   * Asked every few thousand nodes; returning true ends the search. The worker passes a
   * deadline check here, because the solver itself has no clock.
   */
  readonly shouldStop?: () => boolean;
  /** Tables for a stronger estimate; ignored unless built for this board's size. */
  readonly patterns?: PatternDatabase;
}

/** How often to ask `shouldStop`: a power of two, so the check is a bit mask. */
const CHECK_INTERVAL = 4096;

/** Returned by the recursive search instead of a bound, which is never negative. */
const FOUND = -1;
const STOPPED = -2;

/**
 * Finds a shortest solution with IDA*: depth-first search under a cost bound that grows to the
 * next smallest estimate that exceeded it. The estimate is the pattern database when one fits
 * the board, otherwise Manhattan distance plus linear conflict; either is kept up to date move
 * by move instead of recomputed. The search never undoes the move it just made, which removes
 * most repeated boards.
 *
 * Without tables it is practical for 3×3 and most 4×4 boards; with them, for every 4×4 board.
 * Larger boards need `shouldStop` (ADR-0004).
 */
export function solveOptimal(state: PuzzleState, options: SearchOptions = {}): OptimalResult {
  if (!isSolvable(state)) return { status: 'unsolvable' };
  const { rows, cols } = state;
  const { patterns } = options;
  const shouldStop = options.shouldStop ?? (() => false);
  const tiles = Uint8Array.from(state.tiles);
  const neighbors = neighborTable(rows, cols);
  const estimator =
    patterns?.rows === rows && patterns.cols === cols
      ? patternEstimator(patterns, tiles)
      : conflictEstimator(tiles, rows, cols);
  // Zero only on the solved board, for either estimator.
  let remaining = estimator.initial;
  let blank = tiles.indexOf(0);
  let nodes = 0;
  const path: Tile[] = [];

  function search(depth: number, bound: number, previous: number): number {
    const cost = depth + remaining;
    if (cost > bound) return cost;
    if (remaining === 0) return FOUND;
    nodes++;
    if ((nodes & (CHECK_INTERVAL - 1)) === 0 && shouldStop()) return STOPPED;
    let next = Infinity;
    const from = blank;
    for (let k = 0; k < 4; k++) {
      const cell = read(neighbors, from * 4 + k);
      if (cell < 0 || cell === previous) continue;
      const tile = read(tiles, cell);
      tiles[from] = tile;
      tiles[cell] = 0;
      blank = cell;
      const change = estimator.move(tile, cell, from);
      remaining += change;
      path.push(tile);

      const result = search(depth + 1, bound, from);
      // Neither case needs the board restored: the search ends here.
      if (result === FOUND || result === STOPPED) return result;

      path.pop();
      tiles[cell] = tile;
      tiles[from] = 0;
      blank = from;
      remaining -= change;
      estimator.undo(tile, cell, from);
      next = Math.min(next, result);
    }
    return next;
  }

  let bound = remaining;
  for (;;) {
    const result = search(0, bound, -1);
    if (result === FOUND) return { status: 'solved', moves: [...path] };
    if (result === STOPPED) return { status: 'stopped', lowerBound: bound };
    bound = result;
  }
}
