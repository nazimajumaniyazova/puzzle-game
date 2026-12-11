import { test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import { dealtBoard } from '../../test/arbitraries';
import { replay } from '../../test/replay';
import type { PuzzleState } from '../core/index';
import { createRng, createShuffled, createSolved, isSolved } from '../core/index';
import { solveConstructive } from './constructive';
import { solveOptimal } from './ida';

/** A uniformly random solvable board of the given size, as the game deals them. */
const dealt = (rows: number, cols: number, seed: number | string): PuzzleState =>
  createShuffled(rows, cols, createRng(seed));

/** A hint's budget (HINT_BUDGET_MS in src/app/assist.ts): one constructive answer must fit in it. */
const MAX_SOLVE_MS = 1000;

/**
 * CPU time of this process, not wall time: the other test files run in parallel processes, and
 * waiting for a core would count as solving time.
 */
const cpuMs = (): number => {
  const { user, system } = process.cpuUsage();
  return (user + system) / 1000;
};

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
  test.prop([dealtBoard], { numRuns: 50 })(
    'solves any dealt board up to 8×8, rectangles included, in single steps',
    (start) => {
      expect(isSolved(replay(start, solvedMoves(start)))).toBe(true);
    },
  );

  // The constructive solver has no budget of its own: it answers every hint on boards over 4×4,
  // and every 4×4 hint whose search runs out of time, so it must fit in a hint's second. The
  // slowest 8×8 board takes about 65 ms, and about 330 ms under coverage, which CI runs; the
  // margin is for slower runners. This guards against a blow-up, not a small slowdown: the
  // uninstrumented numbers belong to the benchmarks (#90).
  it("solves the largest boards within a hint's budget, even under coverage", () => {
    let slowest = 0;
    for (let i = 0; i < 10; i++) {
      const start = dealt(8, 8, `constructive-speed-${String(i)}`);
      const begin = cpuMs();
      solveConstructive(start);
      slowest = Math.max(slowest, cpuMs() - begin);
    }
    expect(slowest).toBeLessThan(MAX_SOLVE_MS);
  }, 30_000);
});
