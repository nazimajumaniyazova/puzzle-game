import type { PuzzleState } from './types';

/** Why a board is or is not solvable, for tests and for a future "why?" explanation in the UI. */
export type SolvabilityExplanation =
  | {
      /** Odd width: a vertical move jumps a tile over an even number of others. */
      readonly rule: 'odd-width';
      readonly inversions: number;
      readonly solvable: boolean;
    }
  | {
      /** Even width: a vertical move changes the inversion parity and the blank's row together. */
      readonly rule: 'even-width';
      readonly inversions: number;
      /** 1 for the bottom row. */
      readonly blankRowFromBottom: number;
      readonly solvable: boolean;
    };

/**
 * Counts pairs of tiles that are out of order in row-major order, ignoring the blank.
 *
 * From the 2022 version of the game, where the count also wrote tiles into the DOM.
 */
export function countInversions(state: PuzzleState): number {
  const tiles = state.tiles.filter((tile) => tile !== 0);
  return tiles.reduce(
    (count, tile, i) => count + tiles.slice(i + 1).filter((later) => later < tile).length,
    0,
  );
}

/**
 * Explains the solvability rule for a board. This is the algorithm from the 2022 version of the
 * game (inversions plus the blank row for even widths), generalized from square to `rows × cols`
 * boards; the exhaustive tests prove it for every board up to 9 cells.
 *
 * - Odd width: solvable when the number of inversions is even.
 * - Even width: solvable when inversions plus the blank's row counted from the bottom (1-based) is
 *   odd. The row is counted with `rows`, not `cols`: on square boards a mix-up is invisible, on
 *   rectangles it is wrong for half of the boards.
 */
export function explainSolvability(state: PuzzleState): SolvabilityExplanation {
  const inversions = countInversions(state);
  if (state.cols % 2 === 1) {
    return { rule: 'odd-width', inversions, solvable: inversions % 2 === 0 };
  }
  const blankRowFromBottom = state.rows - Math.floor(state.tiles.indexOf(0) / state.cols);
  return {
    rule: 'even-width',
    inversions,
    blankRowFromBottom,
    solvable: (inversions + blankRowFromBottom) % 2 === 1,
  };
}

/** True when the board can reach the solved board by legal moves. */
export function isSolvable(state: PuzzleState): boolean {
  return explainSolvability(state).solvable;
}
