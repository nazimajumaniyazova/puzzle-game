import { fc, test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import { direction } from '../../test/arbitraries';
import type { PuzzleState, Tile } from '../core/index';
import { createRng, createShuffled, createSolved, isSolved, move, slide } from '../core/index';
import { estimate } from './heuristics';
import { solveOptimal } from './ida';

/** Plays `moves` one by one, failing on any move that is not a single step into the blank. */
function replay(state: PuzzleState, moves: readonly Tile[]): PuzzleState {
  return moves.reduce((current, tile) => {
    const cell = current.tiles.indexOf(tile);
    const blank = current.tiles.indexOf(0);
    const rows = Math.abs(Math.floor(cell / current.cols) - Math.floor(blank / current.cols));
    const cols = Math.abs((cell % current.cols) - (blank % current.cols));
    expect(rows + cols, `tile ${String(tile)} is next to the blank`).toBe(1);
    return move(current, tile);
  }, state);
}

/** A board from the benchmark set of ADR-0004. */
const benchmark = (n: string): PuzzleState => createShuffled(4, 4, createRng(`bench-4x4-${n}`));

/** Solvable boards of up to 9 cells, small enough to solve hundreds of times per run. */
const smallBoard = fc
  .constantFrom([2, 2], [2, 3], [3, 2], [2, 4], [4, 2], [3, 3])
  .chain(([rows = 3, cols = 3]) =>
    fc
      .array(direction, { maxLength: 200 })
      .map((dirs) => dirs.reduce((state, dir) => slide(state, dir), createSolved(rows, cols))),
  );

describe('solveOptimal', () => {
  it('returns no moves for the solved board', () => {
    expect(solveOptimal(createSolved(4))).toEqual({ status: 'solved', moves: [] });
  });

  it('finds a single move', () => {
    const state = slide(createSolved(3), 'right');
    expect(solveOptimal(state)).toEqual({ status: 'solved', moves: [8] });
  });

  it('reports a board that cannot be solved', () => {
    const swapped = { ...createSolved(3), tiles: [2, 1, 3, 4, 5, 6, 7, 8, 0] };
    expect(solveOptimal(swapped)).toEqual({ status: 'unsolvable' });
  });

  it('solves a 4×4 benchmark board in its optimal 46 moves', () => {
    const start = benchmark('05');
    const result = solveOptimal(start);
    if (result.status !== 'solved') throw new Error(`expected a solution, got ${result.status}`);
    expect(result.moves).toHaveLength(46);
    expect(isSolved(replay(start, result.moves))).toBe(true);
  });

  it('stops when asked and reports a lower bound', () => {
    // Benchmark 06 needs 67 moves; with linear conflict alone that takes more than a minute.
    const start = benchmark('06');
    const result = solveOptimal(start, { shouldStop: () => true });
    expect(result.status).toBe('stopped');
    if (result.status !== 'stopped') return;
    expect(result.lowerBound).toBeGreaterThanOrEqual(estimate(start));
    expect(result.lowerBound).toBeLessThanOrEqual(67);
  });

  test.prop([smallBoard])(
    'every solution is a chain of single steps that solves the board',
    (start) => {
      const result = solveOptimal(start);
      if (result.status !== 'solved') throw new Error(`expected a solution, got ${result.status}`);
      expect(isSolved(replay(start, result.moves))).toBe(true);
    },
  );
});
