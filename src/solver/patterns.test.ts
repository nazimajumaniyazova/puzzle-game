import { fc, test } from '@fast-check/vitest';
import { beforeAll, describe, expect, it } from 'vitest';

import { replay } from '../../test/replay';
import { walkEstimator, walkSteps } from '../../test/walk';
import type { PuzzleState } from '../core/index';
import {
  createRng,
  createShuffled,
  createSolved,
  isSolved,
  manhattanDistance,
} from '../core/index';
import { solveOptimal } from './ida';
import type { PatternDatabase } from './patterns';
import {
  buildPatternDatabase,
  FOUR_BY_FOUR_GROUPS,
  patternDatabaseSteps,
  patternEstimate,
  patternEstimator,
} from './patterns';

const benchmark = (n: string): PuzzleState => createShuffled(4, 4, createRng(`bench-4x4-${n}`));

/** Optimal lengths of benchmark boards, from ADR-0004; both searches agreed on each. */
const OPTIMAL = { '03': 47, '05': 46, '13': 48, '18': 50, '23': 45 } as const;

// Building the three 4×4 tables takes a few seconds, so this file builds them once.
let db: PatternDatabase;
beforeAll(() => {
  db = buildPatternDatabase(4, 4, FOUR_BY_FOUR_GROUPS);
}, 120_000);

describe('buildPatternDatabase', () => {
  it('rejects groups that leave a tile out, since then a zero estimate would not mean solved', () => {
    expect(() => buildPatternDatabase(2, 2, [[1, 2]])).toThrow();
  });

  it('rejects groups that share a tile', () => {
    expect(() =>
      buildPatternDatabase(2, 2, [
        [1, 2],
        [2, 3],
      ]),
    ).toThrow();
  });

  it('can run one layer at a time, so the worker can answer requests between layers', () => {
    const groups = [
      [1, 2, 3, 4],
      [5, 6, 7, 8],
    ];
    const steps = patternDatabaseSteps(3, 3, groups);
    let layers = 0;
    let step = steps.next();
    for (; !step.done; step = steps.next()) layers++;
    expect(layers).toBeGreaterThan(10);
    expect(step.value).toEqual(buildPatternDatabase(3, 3, groups));
  });
});

describe('the 4×4 pattern database', () => {
  it('indexes each table by the cells of five tiles, 16 each', () => {
    expect(db.tables.map((table) => table.length)).toEqual([16 ** 5, 16 ** 5, 16 ** 5]);
  });

  it('estimates zero for the solved board', () => {
    expect(patternEstimate(db, createSolved(4))).toBe(0);
  });

  test.prop([fc.integer()])('is at least the Manhattan distance', (seed) => {
    const state = createShuffled(4, 4, createRng(seed));
    expect(patternEstimate(db, state)).toBeGreaterThanOrEqual(manhattanDistance(state));
  });

  it.each(Object.entries(OPTIMAL))('never exceeds the optimum of benchmark %s', (n, optimal) => {
    expect(patternEstimate(db, benchmark(n))).toBeLessThanOrEqual(optimal);
  });

  // The search updates each group's index by arithmetic instead of recomputing it.
  test.prop([fc.integer(), walkSteps])(
    'is kept up to date by the search after every move and undo',
    (seed, steps) => {
      const start = createShuffled(4, 4, createRng(seed));
      const create = (tiles: Uint8Array) => patternEstimator(db, tiles);
      const fresh = (state: PuzzleState) => patternEstimate(db, state);
      expect(walkEstimator(start, create, fresh, steps)).toEqual([]);
    },
  );
});

describe('solveOptimal with the pattern database', () => {
  it.each(Object.entries(OPTIMAL))('solves benchmark %s in its optimal %i moves', (n, optimal) => {
    const start = benchmark(n);
    const result = solveOptimal(start, { patterns: db });
    if (result.status !== 'solved') throw new Error(`expected a solution, got ${result.status}`);
    expect(result.moves).toHaveLength(optimal);
    expect(isSolved(replay(start, result.moves))).toBe(true);
  });

  it('solves benchmark 06 in 67 moves, which linear conflict alone does not do in a minute', () => {
    const result = solveOptimal(benchmark('06'), { patterns: db });
    expect(result.status === 'solved' ? result.moves.length : -1).toBe(67);
  }, 60_000);

  it('ignores a database built for another board size', () => {
    const start = createShuffled(3, 3, createRng('patterns-3x3'));
    expect(solveOptimal(start, { patterns: db })).toEqual(solveOptimal(start));
  });
});
