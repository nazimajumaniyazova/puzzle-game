import { fc, test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import { anyBoard, direction, reachableBoard } from '../../test/arbitraries';
import type { PuzzleState } from './index';
import {
  countInversions,
  createSolved,
  explainSolvability,
  isSolvable,
  move,
  slide,
} from './index';

const board = (rows: number, cols: number, tiles: readonly number[]): PuzzleState => ({
  rows,
  cols,
  tiles,
});

/** Swaps the tiles in two cells; the caller passes two different cells. */
const swapCells = (state: PuzzleState, a: number, b: number): PuzzleState => ({
  ...state,
  tiles: state.tiles.map((tile, cell) =>
    cell === a ? (state.tiles[b] ?? tile) : cell === b ? (state.tiles[a] ?? tile) : tile,
  ),
});

/** Two different cells that hold tiles, not the blank, picked by two random numbers. */
const twoTileCells = (state: PuzzleState, first: number, offset: number): [number, number] => {
  const cells = state.tiles.flatMap((tile, cell) => (tile === 0 ? [] : [cell]));
  const i = first % cells.length;
  const j = (i + 1 + (offset % (cells.length - 1))) % cells.length;
  return [cells[i] ?? 0, cells[j] ?? 0];
};

// The commented-out arrays in the 2022 inversionsCount() become regression examples. Back then the
// count also wrote tiles into the DOM (old problem 2); here it is a pure function in a core that
// cannot reach the DOM at all.
describe('2022 fixtures', () => {
  it('counts inversions ignoring the blank', () => {
    expect(countInversions(board(3, 3, [1, 8, 2, 4, 3, 7, 6, 5, 0]))).toBe(10);
  });

  it.each([
    [[13, 2, 10, 3, 1, 12, 8, 4, 5, 0, 9, 6, 15, 14, 11, 7], 41, 2],
    [[10, 3, 0, 1, 4, 11, 7, 12, 13, 2, 9, 5, 15, 8, 14, 6], 39, 4],
  ])('explains a solvable 4×4 board %#', (tiles, inversions, blankRowFromBottom) => {
    expect(explainSolvability(board(4, 4, tiles))).toEqual({
      rule: 'even-width',
      inversions,
      blankRowFromBottom,
      solvable: true,
    });
  });
});

describe('explainSolvability', () => {
  it('uses inversions alone for an odd width', () => {
    expect(explainSolvability(board(2, 3, [1, 2, 3, 5, 4, 0]))).toEqual({
      rule: 'odd-width',
      inversions: 1,
      solvable: false,
    });
  });

  it('counts the blank row from the bottom with rows, not cols', () => {
    // 4 rows × 2 cols, blank in the second row: 3rd row from the bottom. Mixing up rows and cols
    // (cols - floor(blank / rows)) would say 2nd and flip the verdict.
    expect(explainSolvability(board(4, 2, [1, 2, 0, 3, 4, 5, 6, 7]))).toEqual({
      rule: 'even-width',
      inversions: 0,
      blankRowFromBottom: 3,
      solvable: true,
    });
  });

  it('agrees with isSolvable', () => {
    const state = createSolved(4);
    expect(isSolvable(state)).toBe(explainSolvability(state).solvable);
  });
});

describe('properties', () => {
  test.prop([anyBoard, fc.nat({ max: 63 }), direction])(
    'moves never change solvability',
    (state, tile, dir) => {
      expect(isSolvable(move(state, tile))).toBe(isSolvable(state));
      expect(isSolvable(slide(state, dir))).toBe(isSolvable(state));
    },
  );

  // Property 5: every board is reachable or one swap away from reachable, so this checks both
  // sides of the rule on sizes the exhaustive tests cannot cover.
  test.prop([reachableBoard, fc.nat(), fc.nat()])(
    'random walks are solvable, and one swap more makes them unsolvable',
    (state, first, offset) => {
      expect(isSolvable(state)).toBe(true);
      expect(isSolvable(swapCells(state, ...twoTileCells(state, first, offset)))).toBe(false);
    },
  );

  // Property 6: holds for any permutation, reachable or not.
  test.prop([anyBoard, fc.nat(), fc.nat()])(
    'swapping two tiles always flips the answer',
    (state, first, offset) => {
      const swapped = swapCells(state, ...twoTileCells(state, first, offset));
      expect(isSolvable(swapped)).toBe(!isSolvable(state));
    },
  );
});
