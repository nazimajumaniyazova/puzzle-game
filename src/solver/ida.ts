import type { PuzzleState, Tile } from '../core/index';
import { isSolvable, manhattanDistance } from '../core/index';
import { colConflict, linearConflict, read, rowConflict } from './heuristics';

/** The outcome of an optimal search. `moves` are tiles to move one step each, in order. */
export type OptimalResult =
  | { readonly status: 'solved'; readonly moves: readonly Tile[] }
  /** The search was asked to stop; the optimum is at least `lowerBound` moves. */
  | { readonly status: 'stopped'; readonly lowerBound: number }
  | { readonly status: 'unsolvable' };

export interface SearchLimits {
  /**
   * Asked every few thousand nodes; returning true ends the search. The worker passes a
   * deadline check here, because the solver itself has no clock.
   */
  readonly shouldStop?: () => boolean;
}

/** How often to ask `shouldStop`: a power of two, so the check is a bit mask. */
const CHECK_INTERVAL = 4096;

/** Returned by the recursive search instead of a bound, which is never negative. */
const FOUND = -1;
const STOPPED = -2;

/** The four neighbors of each cell, flattened: cell * 4 + k, and -1 where the edge is. */
function neighborTable(rows: number, cols: number): Int8Array {
  const table = new Int8Array(rows * cols * 4).fill(-1);
  for (let cell = 0; cell < rows * cols; cell++) {
    const row = Math.floor(cell / cols);
    const col = cell % cols;
    if (row > 0) table[cell * 4] = cell - cols;
    if (row < rows - 1) table[cell * 4 + 1] = cell + cols;
    if (col > 0) table[cell * 4 + 2] = cell - 1;
    if (col < cols - 1) table[cell * 4 + 3] = cell + 1;
  }
  return table;
}

/**
 * Finds a shortest solution with IDA*: depth-first search under a cost bound that grows to the
 * next smallest estimate that exceeded it. The estimate is Manhattan distance plus linear
 * conflict, kept up to date move by move instead of recomputed: a move changes one tile's
 * Manhattan distance by one and the conflicts of just two rows or two columns. The search never
 * undoes the move it just made, which removes most repeated boards.
 *
 * Practical for 3×3 and most 4×4 boards; larger boards need `shouldStop` (ADR-0004).
 */
export function solveOptimal(state: PuzzleState, limits: SearchLimits = {}): OptimalResult {
  if (!isSolvable(state)) return { status: 'unsolvable' };
  const { rows, cols } = state;
  const shouldStop = limits.shouldStop ?? (() => false);
  const tiles = Uint8Array.from(state.tiles);
  const neighbors = neighborTable(rows, cols);
  const rowCosts = Int16Array.from({ length: rows }, (_, row) => rowConflict(tiles, cols, row));
  const colCosts = Int16Array.from({ length: cols }, (_, col) =>
    colConflict(tiles, rows, cols, col),
  );
  let manhattan = manhattanDistance(state);
  let conflicts = linearConflict(state);
  let blank = tiles.indexOf(0);
  let nodes = 0;
  const path: Tile[] = [];

  const distance = (tile: Tile, cell: number): number =>
    Math.abs(Math.floor((tile - 1) / cols) - Math.floor(cell / cols)) +
    Math.abs(((tile - 1) % cols) - (cell % cols));

  /** Linear conflict of one row (`vertical` move) or one column, on the current board. */
  const lineCost = (vertical: boolean, line: number): number =>
    vertical ? rowConflict(tiles, cols, line) : colConflict(tiles, rows, cols, line);

  function search(depth: number, bound: number, previous: number): number {
    const cost = depth + manhattan + conflicts;
    if (cost > bound) return cost;
    if (manhattan === 0) return FOUND;
    nodes++;
    if ((nodes & (CHECK_INTERVAL - 1)) === 0 && shouldStop()) return STOPPED;
    let next = Infinity;
    const from = blank;
    for (let k = 0; k < 4; k++) {
      const cell = read(neighbors, from * 4 + k);
      if (cell < 0 || cell === previous) continue;
      const tile = read(tiles, cell);
      // A vertical move changes which tiles sit in two rows and keeps every column in order;
      // a horizontal move does the same to two columns.
      const vertical = Math.floor(cell / cols) !== Math.floor(from / cols);
      const a = vertical ? Math.floor(cell / cols) : cell % cols;
      const b = vertical ? Math.floor(from / cols) : from % cols;
      const costs = vertical ? rowCosts : colCosts;
      const oldA = read(costs, a);
      const oldB = read(costs, b);
      const manhattanChange = distance(tile, from) - distance(tile, cell);

      tiles[from] = tile;
      tiles[cell] = 0;
      blank = cell;
      manhattan += manhattanChange;
      const newA = lineCost(vertical, a);
      const newB = lineCost(vertical, b);
      costs[a] = newA;
      costs[b] = newB;
      const conflictChange = newA + newB - oldA - oldB;
      conflicts += conflictChange;
      path.push(tile);

      const result = search(depth + 1, bound, from);
      // Neither case needs the board restored: the search ends here.
      if (result === FOUND || result === STOPPED) return result;

      path.pop();
      tiles[cell] = tile;
      tiles[from] = 0;
      blank = from;
      manhattan -= manhattanChange;
      costs[a] = oldA;
      costs[b] = oldB;
      conflicts -= conflictChange;
      next = Math.min(next, result);
    }
    return next;
  }

  let bound = manhattan + conflicts;
  for (;;) {
    const result = search(0, bound, -1);
    if (result === FOUND) return { status: 'solved', moves: [...path] };
    if (result === STOPPED) return { status: 'stopped', lowerBound: bound };
    bound = result;
  }
}
