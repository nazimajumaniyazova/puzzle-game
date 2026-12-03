import { createSolved, manhattanDistance } from './puzzle';
import type { Rng } from './rng';
import { isSolvable } from './solvability';
import type { PuzzleState } from './types';

/**
 * A uniformly random arrangement of all cells. Each step picks one of the remaining tiles, which
 * is Fisher and Yates' original method; with at most 64 cells the O(n²) of `splice` costs nothing
 * and, unlike in-place swaps, never reads an index that the type system says may be missing.
 */
function randomPermutation(state: PuzzleState, rng: Rng): PuzzleState {
  const pool = [...state.tiles];
  const tiles: number[] = [];
  while (pool.length > 0) {
    // The bias of floor(x * n) for n ≤ 64 and 32-bit x is below 64 / 2^32: negligible.
    tiles.push(...pool.splice(Math.floor(rng.next() * pool.length), 1));
  }
  return { ...state, tiles };
}

/**
 * Makes an unsolvable board solvable by swapping tiles 1 and 2 wherever they are; a solvable
 * board is returned as is. Swapping two fixed tiles is its own inverse and always flips
 * solvability, so it pairs every unsolvable board with exactly one solvable board: after a uniform
 * shuffle every solvable board is equally likely (ADR-0002). Exported for the exhaustive test.
 */
export function fixParity(state: PuzzleState): PuzzleState {
  if (isSolvable(state)) return state;
  return {
    ...state,
    tiles: state.tiles.map((tile) => (tile === 1 ? 2 : tile === 2 ? 1 : tile)),
  };
}

/**
 * Creates a random solvable board, deterministically for a given generator: a uniform
 * permutation, made solvable by `fixParity` (ADR-0002). Boards that are too easy are drawn again:
 * the threshold is a Manhattan distance of `rows * cols` (at least 4, so the solved board never
 * passes). It keeps 42% of 2×2 boards, 97% of 3×3 boards and practically all larger ones.
 *
 * @throws RangeError for sizes outside 2..8, like `createSolved`.
 */
export function createShuffled(rows: number, cols: number, rng: Rng): PuzzleState {
  const solved = createSolved(rows, cols);
  const minDistance = rows * cols;
  for (;;) {
    const state = fixParity(randomPermutation(solved, rng));
    if (manhattanDistance(state) >= minDistance) return state;
  }
}
