import { fc, test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import { anyBoard, direction } from '../../test/arbitraries';
// Through the public API, so the tests cover what the rest of the app can use.
import type { Direction, PuzzleState } from './index';
import {
  createSolved,
  isSolvable,
  isSolved,
  isValid,
  manhattanDistance,
  movableTiles,
  move,
  slide,
  swapCells,
} from './index';

const board = (rows: number, cols: number, tiles: readonly number[]): PuzzleState => ({
  rows,
  cols,
  tiles,
});

// Frozen input makes any mutation inside the core throw (ES modules run in strict mode).
const frozen = (state: PuzzleState): PuzzleState =>
  Object.freeze({ ...state, tiles: Object.freeze([...state.tiles]) });

const OPPOSITE: Readonly<Record<Direction, Direction>> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

describe('createSolved', () => {
  it('puts tiles in order with the blank last', () => {
    expect(createSolved(3)).toEqual(board(3, 3, [1, 2, 3, 4, 5, 6, 7, 8, 0]));
    expect(createSolved(2, 4)).toEqual(board(2, 4, [1, 2, 3, 4, 5, 6, 7, 0]));
  });

  it.each([1, 9, 2.5, Number.NaN])('rejects size %s', (size) => {
    expect(() => createSolved(size)).toThrow(RangeError);
    expect(() => createSolved(3, size)).toThrow(RangeError);
  });
});

describe('isSolved', () => {
  it('is true only for the solved board', () => {
    expect(isSolved(createSolved(4))).toBe(true);
    expect(isSolved(board(2, 2, [1, 2, 0, 3]))).toBe(false);
    expect(isSolved(board(2, 2, [0, 1, 2, 3]))).toBe(false);
  });
});

describe('move', () => {
  const solved = frozen(createSolved(3));

  it('moves a tile next to the blank', () => {
    expect(move(solved, 8)).toEqual(board(3, 3, [1, 2, 3, 4, 5, 6, 7, 0, 8]));
  });

  it('shifts a whole row toward the blank', () => {
    expect(move(solved, 7)).toEqual(board(3, 3, [1, 2, 3, 4, 5, 6, 0, 7, 8]));
  });

  it('shifts a whole column toward the blank', () => {
    expect(move(solved, 3)).toEqual(board(3, 3, [1, 2, 0, 4, 5, 3, 7, 8, 6]));
  });

  it.each([
    ['not in line with the blank', 1],
    ['the blank itself', 0],
    ['not on the board', 42],
  ])('returns the same object for a tile %s', (_, tile) => {
    expect(move(solved, tile)).toBe(solved);
  });
});

describe('slide', () => {
  const solved = frozen(createSolved(3));

  it('moves the neighbor that travels in the given direction', () => {
    expect(slide(solved, 'right')).toEqual(board(3, 3, [1, 2, 3, 4, 5, 6, 7, 0, 8]));
    expect(slide(solved, 'down')).toEqual(board(3, 3, [1, 2, 3, 4, 5, 0, 7, 8, 6]));
  });

  it('returns the same object when no tile can travel that way', () => {
    expect(slide(solved, 'up')).toBe(solved);
    expect(slide(solved, 'left')).toBe(solved);
  });
});

describe('manhattanDistance', () => {
  it('sums how far each tile is from its goal cell, ignoring the blank', () => {
    expect(manhattanDistance(createSolved(3))).toBe(0);
    expect(manhattanDistance(board(3, 3, [1, 2, 3, 4, 5, 6, 7, 0, 8]))).toBe(1);
    // Tile 1 is two rows and one column from its goal cell; tiles 3 and 4 are swapped (1 each).
    expect(manhattanDistance(board(3, 2, [0, 2, 4, 3, 5, 1]))).toBe(5);
  });
});

describe('movableTiles', () => {
  it('lists the tiles in the blank row and column in board order', () => {
    expect(movableTiles(createSolved(3))).toEqual([3, 6, 7, 8]);
  });
});

describe('isValid', () => {
  it('accepts boards from createSolved', () => {
    expect(isValid(createSolved(2))).toBe(true);
    expect(isValid(createSolved(8, 3))).toBe(true);
  });

  it.each([
    ['null', null],
    ['a number', 7],
    ['an object without rows', { cols: 2, tiles: [1, 2, 3, 0] }],
    ['an object without cols', { rows: 2, tiles: [1, 2, 3, 0] }],
    ['an object without tiles', { rows: 2, cols: 2 }],
    ['tiles that are not an array', { rows: 2, cols: 2, tiles: '1230' }],
    ['a size that is not a number', { rows: '2', cols: 2, tiles: [1, 2, 3, 0] }],
    ['a size below 2', { rows: 1, cols: 4, tiles: [1, 2, 3, 0] }],
    ['a size above 8', { rows: 9, cols: 2, tiles: [] }],
    ['a fractional size', { rows: 2.5, cols: 2, tiles: [1, 2, 3, 0] }],
    ['the wrong number of tiles', { rows: 2, cols: 2, tiles: [1, 2, 0] }],
    ['a duplicate tile', { rows: 2, cols: 2, tiles: [1, 1, 2, 0] }],
    ['a tile out of range', { rows: 2, cols: 2, tiles: [1, 2, 4, 0] }],
    ['a non-integer tile', { rows: 2, cols: 2, tiles: [1, 2, 0.5, 0] }],
  ])('rejects %s', (_, value) => {
    expect(isValid(value)).toBe(false);
  });
});

describe('swapCells', () => {
  it('swaps two cells, the blank included', () => {
    expect(swapCells(board(2, 2, [1, 2, 3, 0]), 0, 1).tiles).toEqual([2, 1, 3, 0]);
    expect(swapCells(board(2, 2, [1, 2, 3, 0]), 3, 0).tiles).toEqual([0, 2, 3, 1]);
  });

  it.each([
    ['the same cell twice', 1, 1],
    ['a cell before the board', -1, 0],
    ['a cell past the board', 0, 4],
    ['a cell that is not a whole number', 0.5, 1],
  ])('returns the same board for %s', (_, a, b) => {
    const state = createSolved(2);
    expect(swapCells(state, a, b)).toBe(state);
  });
});

describe('properties', () => {
  const cellPair = (state: PuzzleState) =>
    fc.tuple(fc.nat({ max: state.tiles.length - 1 }), fc.nat({ max: state.tiles.length - 1 }));

  // The rule the Lab teaches: swapping two tiles, not the blank, always flips solvability. That
  // is why the 2022 game's random swaps gave unsolvable boards half of the time.
  test.prop([anyBoard.chain((state) => fc.tuple(fc.constant(state), cellPair(state)))])(
    'swapping two tiles flips solvability, and swapping back undoes it',
    ([state, [a, b]]) => {
      fc.pre(a !== b && state.tiles[a] !== 0 && state.tiles[b] !== 0);
      const swapped = swapCells(frozen(state), a, b);
      expect(isValid(swapped)).toBe(true);
      expect(isSolvable(swapped)).toBe(!isSolvable(state));
      expect(swapCells(swapped, a, b)).toEqual(state);
    },
  );

  test.prop([anyBoard, direction])(
    'a slide changes the Manhattan distance by exactly one',
    (state, dir) => {
      const next = slide(state, dir);
      fc.pre(next !== state);
      expect(Math.abs(manhattanDistance(next) - manhattanDistance(state))).toBe(1);
    },
  );

  test.prop([anyBoard, direction])('a slide and its opposite cancel out', (state, dir) => {
    const once = slide(state, dir);
    fc.pre(once !== state);
    expect(slide(once, OPPOSITE[dir])).toEqual(state);
  });

  test.prop([anyBoard, fc.nat()])(
    'moving the tile that filled the blank undoes a move',
    (state, pick) => {
      const tiles = movableTiles(state);
      const tile = tiles[pick % tiles.length] ?? 0;
      const moved = move(state, tile);
      const back = moved.tiles[state.tiles.indexOf(0)] ?? 0;
      expect(move(moved, back)).toEqual(state);
    },
  );

  test.prop([anyBoard, fc.nat({ max: 63 })])(
    'move never mutates and changes the board exactly for movable tiles',
    (state, tile) => {
      const input = frozen(state);
      const result = move(input, tile);
      expect(result === input).toBe(!movableTiles(input).includes(tile));
    },
  );

  test.prop([anyBoard, direction])('slide never mutates its input', (state, dir) => {
    expect(() => slide(frozen(state), dir)).not.toThrow();
  });

  // Moves keep the board a valid permutation of the same size. The solvability half of this
  // invariant (property 4) is added with isSolvable in #13.
  test.prop([anyBoard, fc.nat({ max: 63 }), direction])(
    'moves keep a valid board of the same size',
    (state, tile, dir) => {
      for (const next of [move(state, tile), slide(state, dir)]) {
        expect(isValid(next)).toBe(true);
        expect([next.rows, next.cols]).toEqual([state.rows, state.cols]);
      }
    },
  );

  test.prop([anyBoard])('the blank row and column hold rows + cols - 2 movable tiles', (state) => {
    expect(movableTiles(state)).toHaveLength(state.rows + state.cols - 2);
  });
});
