import { fc } from '@fast-check/vitest';

import type { Direction, PuzzleState } from '../src/core/index';
import { createRng, createShuffled, createSolved, slide } from '../src/core/index';

/** Board dimensions the core supports: 2..8 rows and columns, not necessarily square. */
const boardSize = fc.record({
  rows: fc.integer({ min: 2, max: 8 }),
  cols: fc.integer({ min: 2, max: 8 }),
});

/**
 * Any arrangement of the tiles, solvable or not. Move rules do not depend on solvability, so
 * properties of `move` and `slide` must hold on every permutation.
 */
export const anyBoard: fc.Arbitrary<PuzzleState> = boardSize.chain(({ rows, cols }) => {
  const cells = Array.from({ length: rows * cols }, (_, i) => i);
  return fc
    .shuffledSubarray(cells, { minLength: cells.length, maxLength: cells.length })
    .map((tiles) => ({ rows, cols, tiles }));
});

export const direction: fc.Arbitrary<Direction> = fc.constantFrom('up', 'down', 'left', 'right');

/**
 * A board reached by random moves from the solved one, so it is solvable by construction. Used to
 * test the solvability rule on boards too large for the exhaustive tests.
 */
export const reachableBoard: fc.Arbitrary<PuzzleState> = boardSize.chain(({ rows, cols }) =>
  fc
    .array(direction, { maxLength: 300 })
    .map((moves) => moves.reduce((state, dir) => slide(state, dir), createSolved(rows, cols))),
);

/** A board as the game deals it: uniformly random among the solvable ones, of any size. */
export const dealtBoard: fc.Arbitrary<PuzzleState> = fc
  .tuple(boardSize, fc.integer())
  .map(([{ rows, cols }, seed]) => createShuffled(rows, cols, createRng(seed)));
