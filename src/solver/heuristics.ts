import type { PuzzleState, Tile } from '../core/index';
import { manhattanDistance } from '../core/index';

const BLANK = 0;

/**
 * Reads a cell the caller knows exists. The solver computes every index from the board size,
 * so the fallback never runs; it is here once instead of at every read, to satisfy
 * `noUncheckedIndexedAccess`.
 */
export const read = (cells: ArrayLike<number>, index: number): number => cells[index] ?? BLANK;

/**
 * Scratch space for `longestRun`, reused because the solver recomputes conflicts in its inner
 * loop. A line holds at most 8 tiles. Nothing outside this module sees it.
 */
const tails = new Int8Array(8);

/**
 * Patience sorting: appends `value` to the runs kept in `tails` and returns the new length of the
 * longest strictly increasing run. `length` is the length before this value.
 */
function extendRun(value: number, length: number): number {
  let i = 0;
  while (i < length && read(tails, i) < value) i++;
  tails[i] = value;
  return i === length ? length + 1 : length;
}

/**
 * Extra moves forced by tiles of one row that are already in their goal row but in the wrong
 * order. Tiles whose goal columns increase from left to right can stay; every other one must
 * step out of the row and back, two moves that Manhattan distance does not count. The fewest
 * tiles to move out are those outside the longest increasing run of goal columns.
 */
function rowConflict(tiles: ArrayLike<number>, cols: number, row: number): number {
  let inLine = 0;
  let run = 0;
  for (let col = 0; col < cols; col++) {
    const tile = read(tiles, row * cols + col);
    if (tile === BLANK || Math.floor((tile - 1) / cols) !== row) continue;
    inLine++;
    run = extendRun((tile - 1) % cols, run);
  }
  return 2 * (inLine - run);
}

/** The same as `rowConflict` for a column: goal rows must increase from top to bottom. */
function colConflict(tiles: ArrayLike<number>, rows: number, cols: number, col: number): number {
  let inLine = 0;
  let run = 0;
  for (let row = 0; row < rows; row++) {
    const tile = read(tiles, row * cols + col);
    if (tile === BLANK || (tile - 1) % cols !== col) continue;
    inLine++;
    run = extendRun(Math.floor((tile - 1) / cols), run);
  }
  return 2 * (inLine - run);
}

/**
 * Linear conflict: moves beyond Manhattan distance that tiles in the right row or column, but in
 * the wrong order, must make to pass each other. Row conflicts add vertical moves and column
 * conflicts horizontal ones, so the two sums add up without counting a move twice.
 */
export function linearConflict(state: PuzzleState): number {
  const { rows, cols, tiles } = state;
  let total = 0;
  for (let row = 0; row < rows; row++) total += rowConflict(tiles, cols, row);
  for (let col = 0; col < cols; col++) total += colConflict(tiles, rows, cols, col);
  return total;
}

/**
 * A lower bound on the moves needed to solve `state`: Manhattan distance plus linear conflict.
 * It never overestimates, which is what makes IDA* optimal; `heuristics.exhaustive.test.ts`
 * proves that on every board of up to 9 cells.
 */
export function estimate(state: PuzzleState): number {
  return manhattanDistance(state) + linearConflict(state);
}

/**
 * A lower bound on the moves left, kept up to date while IDA* moves tiles on its board. It must
 * be zero only on the solved board, because the search stops there.
 */
export interface Estimator {
  /** The bound for the board the search starts from. */
  readonly initial: number;
  /** `tile` has moved from cell `from` to cell `to` on the board; returns the bound's change. */
  move(tile: Tile, from: number, to: number): number;
  /** Takes back the latest `move`, which moved `tile` from `from` to `to`. */
  undo(tile: Tile, from: number, to: number): void;
}

/**
 * Manhattan distance plus linear conflict for the board `tiles`, which the search changes in
 * place. A move changes one tile's Manhattan distance by one, and the conflicts of only two rows
 * (vertical move) or two columns (horizontal move): those two are recomputed, and their old
 * values saved for `undo`.
 */
export function conflictEstimator(tiles: Uint8Array, rows: number, cols: number): Estimator {
  const rowCosts = Int16Array.from({ length: rows }, (_, row) => rowConflict(tiles, cols, row));
  const colCosts = Int16Array.from({ length: cols }, (_, col) =>
    colConflict(tiles, rows, cols, col),
  );
  // Old costs, two a move, as a stack; written by index to skip `push` and `pop` in the search.
  const saved: number[] = [];
  let top = 0;
  const distance = (tile: Tile, cell: number): number =>
    Math.abs(Math.floor((tile - 1) / cols) - Math.floor(cell / cols)) +
    Math.abs(((tile - 1) % cols) - (cell % cols));
  const lineCost = (vertical: boolean, line: number): number =>
    vertical ? rowConflict(tiles, cols, line) : colConflict(tiles, rows, cols, line);

  let initial = 0;
  tiles.forEach((tile, cell) => {
    if (tile !== BLANK) initial += distance(tile, cell);
  });
  initial += rowCosts.reduce((sum, cost) => sum + cost, 0);
  initial += colCosts.reduce((sum, cost) => sum + cost, 0);

  return {
    initial,
    move(tile, from, to) {
      // A vertical move changes which tiles sit in two rows and keeps every column in order; a
      // horizontal move does the same to two columns.
      const vertical = Math.floor(from / cols) !== Math.floor(to / cols);
      const a = vertical ? Math.floor(from / cols) : from % cols;
      const b = vertical ? Math.floor(to / cols) : to % cols;
      const costs = vertical ? rowCosts : colCosts;
      const oldA = read(costs, a);
      const oldB = read(costs, b);
      saved[top++] = oldA;
      saved[top++] = oldB;
      const newA = lineCost(vertical, a);
      const newB = lineCost(vertical, b);
      costs[a] = newA;
      costs[b] = newB;
      return distance(tile, to) - distance(tile, from) + newA + newB - oldA - oldB;
    },
    undo(_tile, from, to) {
      const vertical = Math.floor(from / cols) !== Math.floor(to / cols);
      const a = vertical ? Math.floor(from / cols) : from % cols;
      const b = vertical ? Math.floor(to / cols) : to % cols;
      const costs = vertical ? rowCosts : colCosts;
      costs[b] = read(saved, --top);
      costs[a] = read(saved, --top);
    },
  };
}
