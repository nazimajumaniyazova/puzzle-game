import { test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import { anyBoard, dealtBoard } from '../../test/arbitraries';
import { walkEstimator, walkSteps } from '../../test/walk';
import type { PuzzleState } from '../core/index';
import { createSolved, manhattanDistance } from '../core/index';
import { conflictEstimator, estimate, linearConflict } from './heuristics';

const board = (rows: number, cols: number, tiles: readonly number[]): PuzzleState => ({
  rows,
  cols,
  tiles,
});

describe('linearConflict', () => {
  it('is zero on the solved board', () => {
    expect(linearConflict(createSolved(4))).toBe(0);
  });

  it('adds two moves for two swapped tiles in their goal row', () => {
    expect(linearConflict(board(3, 3, [2, 1, 3, 4, 5, 6, 7, 8, 0]))).toBe(2);
  });

  it('counts the tiles that must leave the line, not the pairs in conflict', () => {
    // 3 2 1: three pairs in conflict, but moving two tiles out of the way is enough.
    expect(linearConflict(board(3, 3, [3, 2, 1, 4, 5, 6, 7, 8, 0]))).toBe(4);
  });

  it('finds conflicts in columns', () => {
    expect(linearConflict(board(3, 3, [4, 2, 3, 1, 5, 6, 7, 8, 0]))).toBe(2);
  });

  it('ignores tiles whose goal is in another line', () => {
    // 4 sits in row 0 and 2 in column 0, but neither belongs to the line it is in.
    expect(linearConflict(board(3, 3, [1, 4, 3, 2, 5, 6, 7, 8, 0]))).toBe(0);
  });

  it('uses rows and columns correctly on rectangles', () => {
    expect(linearConflict(board(2, 4, [2, 1, 3, 4, 5, 6, 7, 0]))).toBe(2);
    // Column 0 of a 4×2 board holds 3 1 5 7: tile 3 has to leave it.
    expect(linearConflict(board(4, 2, [3, 2, 1, 4, 5, 6, 7, 0]))).toBe(2);
  });

  test.prop([anyBoard])('is even and never negative', (state) => {
    const value = linearConflict(state);
    expect(value % 2).toBe(0);
    expect(value).toBeGreaterThanOrEqual(0);
  });
});

describe('estimate', () => {
  test.prop([anyBoard])('is Manhattan distance plus linear conflict', (state) => {
    expect(estimate(state)).toBe(manhattanDistance(state) + linearConflict(state));
  });
});

// IDA* never recomputes the estimate: it updates it after each move and takes the update back on
// the way out. A wrong update would make it miss shortest solutions without any error.
describe('conflictEstimator', () => {
  test.prop([dealtBoard, walkSteps])(
    'agrees with the estimate from scratch after every move and undo',
    (start, steps) => {
      const create = (tiles: Uint8Array) => conflictEstimator(tiles, start.rows, start.cols);
      expect(walkEstimator(start, create, estimate, steps)).toEqual([]);
    },
  );
});
