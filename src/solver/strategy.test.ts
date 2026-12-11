import { fc, test } from '@fast-check/vitest';
import { describe, expect, it, vi } from 'vitest';

import { dealtBoard } from '../../test/arbitraries';
import { replay } from '../../test/replay';
import type { PuzzleState } from '../core/index';
import { createRng, createShuffled, createSolved, isSolved } from '../core/index';
import { solveOptimal } from './ida';
import { solve } from './strategy';

const benchmark = (n: string): PuzzleState => createShuffled(4, 4, createRng(`bench-4x4-${n}`));

/** Short, so that 4×4 boards also reach the fallback to the constructive solver. */
const SEARCH_BUDGET_MS = 50;

const movesOf = (result: ReturnType<typeof solve>) =>
  result.status === 'solved' ? result.moves : undefined;

describe('solve', () => {
  it('returns no moves for the solved board, as an optimal solution', () => {
    expect(solve(createSolved(3))).toEqual({ status: 'solved', moves: [], optimal: true });
  });

  it.each([2, 5])('reports a %i×%i board that cannot be solved', (size) => {
    const tiles = createSolved(size).tiles.slice();
    [tiles[0], tiles[1]] = [tiles[1] ?? 0, tiles[0] ?? 0];
    expect(solve({ rows: size, cols: size, tiles })).toEqual({ status: 'unsolvable' });
  });

  test.prop([fc.integer()])('solves 3×3 boards optimally', (seed) => {
    const start = createShuffled(3, 3, createRng(seed));
    const optimal = solveOptimal(start);
    expect(solve(start)).toEqual({
      status: 'solved',
      moves: optimal.status === 'solved' ? optimal.moves : [],
      optimal: true,
    });
  });

  it('solves a 4×4 board optimally when the search finishes in time', () => {
    const result = solve(benchmark('05'), { shouldStop: () => false });
    expect(result.status === 'solved' && result.optimal).toBe(true);
    expect(movesOf(result)).toHaveLength(46);
  });

  it('falls back to the constructive solver when the 4×4 search runs out of time', () => {
    const start = benchmark('06');
    const result = solve(start, { shouldStop: () => true });
    expect(result.status === 'solved' && result.optimal).toBe(false);
    expect(isSolved(replay(start, movesOf(result) ?? []))).toBe(true);
  });

  it.each([5, 8])('goes straight to the constructive solver on %i×%i boards', (size) => {
    const start = createShuffled(size, size, createRng(`strategy-${String(size)}`));
    const shouldStop = vi.fn(() => false);
    const result = solve(start, { shouldStop });
    expect(result.status === 'solved' && result.optimal).toBe(false);
    expect(isSolved(replay(start, movesOf(result) ?? []))).toBe(true);
    expect(shouldStop).not.toHaveBeenCalled();
  });

  // What the worker runs for every request. Fixed at 50 runs, also in the nightly build: a 4×4
  // board spends its whole budget searching before the constructive solver answers.
  test.prop([dealtBoard], { numRuns: 50 })(
    'solves any dealt board up to 8×8 in single steps, and claims optimal only up to 4×4',
    (start) => {
      const deadline = performance.now() + SEARCH_BUDGET_MS;
      const result = solve(start, { shouldStop: () => performance.now() > deadline });
      if (result.status !== 'solved') throw new Error(`expected a solution, got ${result.status}`);
      expect(isSolved(replay(start, result.moves))).toBe(true);
      if (result.optimal) expect(start.rows * start.cols).toBeLessThanOrEqual(16);
    },
  );
});
