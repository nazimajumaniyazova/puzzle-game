import { fc } from '@fast-check/vitest';

import type { Direction, PuzzleState } from '../src/core/types';

/** Board dimensions the core supports: 2..8 rows and columns, not necessarily square. */
export const boardSize = fc.record({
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
