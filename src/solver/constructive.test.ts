import { fc, test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import { replay } from '../../test/replay';
import type { PuzzleState } from '../core/index';
import { createRng, createShuffled, createSolved, isSolved } from '../core/index';
import { solveConstructive } from './constructive';
import { solveOptimal } from './ida';

/** A uniformly random solvable board of the given size, as the game deals them. */
const dealt = (rows: number, cols: number, seed: number | string): PuzzleState =>
  createShuffled(rows, cols, createRng(seed));

const anyDealtBoard = fc
  .record({
    rows: fc.integer({ min: 2, max: 8 }),
    cols: fc.integer({ min: 2, max: 8 }),
    seed: fc.integer(),
  })
  .map(({ rows, cols, seed }) => dealt(rows, cols, seed));

function solvedMoves(state: PuzzleState): readonly number[] {
  const result = solveConstructive(state);
  if (result.status !== 'solved') throw new Error(`expected a solution, got ${result.status}`);
  return result.moves;
}

describe('solveConstructive', () => {
  it('returns no moves for the solved board', () => {
    expect(solveConstructive(createSolved(8))).toEqual({ status: 'solved', moves: [] });
  });

  it('reports a board that cannot be solved', () => {
    const swapped = { ...createSolved(5), tiles: [2, 1, ...createSolved(5).tiles.slice(2)] };
    expect(solveConstructive(swapped)).toEqual({ status: 'unsolvable' });
  });

  it('is optimal on boards of up to 3×3, which it hands to IDA*', () => {
    const start = dealt(3, 3, 'constructive-3x3');
    const optimal = solveOptimal(start);
    if (optimal.status !== 'solved') throw new Error('expected an optimal solution');
    expect(solvedMoves(start)).toHaveLength(optimal.moves.length);
  });

  it('solves a 4×4 benchmark board, in no fewer moves than the optimum', () => {
    const start = dealt(4, 4, 'bench-4x4-05');
    const moves = solvedMoves(start);
    expect(moves.length).toBeGreaterThanOrEqual(46);
    expect(isSolved(replay(start, moves))).toBe(true);
  });

  it.each([5, 6, 7, 8])('solves dealt boards of size %i', (size) => {
    for (const seed of ['a', 'b', 'c']) {
      const start = dealt(size, size, `constructive-${String(size)}-${seed}`);
      expect(isSolved(replay(start, solvedMoves(start)))).toBe(true);
    }
  });

  // Fixed at 50 runs, also in the nightly build: one 8×8 board takes up to 0.1 s, and 50 random
  // sizes and seeds already cover every branch of the line order.
  test.prop([anyDealtBoard], { numRuns: 50 })(
    'solves any dealt board up to 8×8, rectangles included, in single steps',
    (start) => {
      expect(isSolved(replay(start, solvedMoves(start)))).toBe(true);
    },
  );
});
