import { fc, test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import {
  createRng,
  createShuffled,
  isSolvable,
  isSolved,
  isValid,
  manhattanDistance,
} from './index';

const size = fc.integer({ min: 2, max: 8 });
const seed = fc.oneof(fc.string(), fc.integer());

describe('properties', () => {
  // Property 1, and the regression test for old problem 1: the 2022 game produced unsolvable
  // boards about half of the time.
  test.prop([size, size, seed])(
    'boards are valid, solvable, unsolved and not too easy',
    (rows, cols, s) => {
      const state = createShuffled(rows, cols, createRng(s));
      expect(isValid(state)).toBe(true);
      expect([state.rows, state.cols]).toEqual([rows, cols]);
      expect(isSolvable(state)).toBe(true);
      expect(isSolved(state)).toBe(false);
      expect(manhattanDistance(state)).toBeGreaterThanOrEqual(rows * cols);
    },
  );

  // Property 7: the daily puzzle and shared seeds rely on this.
  test.prop([size, size, seed])('the same seed gives the same board', (rows, cols, s) => {
    expect(createShuffled(rows, cols, createRng(s))).toEqual(
      createShuffled(rows, cols, createRng(s)),
    );
  });
});

describe('createShuffled', () => {
  // Regression test for old problem 5: in 2022 the blank never landed in the first cell.
  it('puts the blank in every cell of a 3×3 board over 1000 seeds', () => {
    const blankCells = new Set(
      Array.from({ length: 1000 }, (_, i) => createShuffled(3, 3, createRng(i)).tiles.indexOf(0)),
    );
    expect([...blankCells].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('gives different boards for different seeds', () => {
    expect(createShuffled(4, 4, createRng('a'))).not.toEqual(createShuffled(4, 4, createRng('b')));
  });
});
