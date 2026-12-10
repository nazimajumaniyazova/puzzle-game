import type { PuzzleState } from '../core/index';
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
export function rowConflict(tiles: ArrayLike<number>, cols: number, row: number): number {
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
export function colConflict(
  tiles: ArrayLike<number>,
  rows: number,
  cols: number,
  col: number,
): number {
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
