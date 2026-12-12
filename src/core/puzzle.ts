import type { Direction, PuzzleState, Tile } from './types';

const MIN_SIZE = 2;
const MAX_SIZE = 8;

const BLANK: Tile = 0;

const isSize = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= MIN_SIZE && value <= MAX_SIZE;

/** Where the tile that travels in each direction sits relative to the blank: [row, col]. */
const SOURCE_OFFSET: Readonly<Record<Direction, readonly [number, number]>> = {
  up: [1, 0],
  down: [-1, 0],
  left: [0, 1],
  right: [0, -1],
};

/**
 * Creates the solved board: tiles 1..n-1 in row-major order, blank in the last cell.
 *
 * @throws RangeError if a size is not an integer from 2 to 8. That is a programming error, not
 * an expected failure: sizes come from code, never from untrusted input.
 */
export function createSolved(rows: number, cols: number = rows): PuzzleState {
  if (!isSize(rows) || !isSize(cols)) {
    throw new RangeError(
      `Board size must be an integer from ${String(MIN_SIZE)} to ${String(MAX_SIZE)}, got ${String(rows)}×${String(cols)}`,
    );
  }
  const count = rows * cols;
  return { rows, cols, tiles: Array.from({ length: count }, (_, cell) => (cell + 1) % count) };
}

/**
 * Shifts the tile at `from`, and every tile between it and the blank, one cell toward the blank.
 * The caller guarantees that `from` is in the blank's row or column and is not the blank.
 */
function shiftToBlank(state: PuzzleState, from: number): PuzzleState {
  const { cols, tiles } = state;
  const blank = tiles.indexOf(BLANK);
  const sameRow = Math.floor(from / cols) === Math.floor(blank / cols);
  const step = Math.sign(from - blank) * (sameRow ? 1 : cols);
  const [low, high] = from < blank ? [from, blank] : [blank, from];
  const next = [...tiles];
  // Writes only: each tile on the way moves one step back toward the blank. Reading `tiles` by
  // index would need a fallback for `undefined` that can never happen.
  tiles.forEach((tile, cell) => {
    const between = cell >= low && cell <= high && cell !== blank;
    if (between && (sameRow || cell % cols === blank % cols)) next[cell - step] = tile;
  });
  next[from] = BLANK;
  return { ...state, tiles: next };
}

/**
 * Moves `tile` toward the blank. If the tile is in the blank's row or column, it and every tile
 * between it and the blank shift one cell, so one click can move a whole row.
 *
 * @returns a new board, or the same object (`===`) when the move is not possible: the store
 * uses that to skip rendering and counting. The input is never mutated.
 */
export function move(state: PuzzleState, tile: Tile): PuzzleState {
  const from = state.tiles.indexOf(tile);
  if (tile === BLANK || from === -1) return state;
  const blank = state.tiles.indexOf(BLANK);
  const sameRow = Math.floor(from / state.cols) === Math.floor(blank / state.cols);
  const sameCol = from % state.cols === blank % state.cols;
  return sameRow || sameCol ? shiftToBlank(state, from) : state;
}

/**
 * One step from the keyboard or a swipe: the neighbor of the blank that travels in `direction`
 * moves into it.
 *
 * @returns a new board, or the same object when no tile can travel that way.
 */
export function slide(state: PuzzleState, direction: Direction): PuzzleState {
  const blank = state.tiles.indexOf(BLANK);
  const [rowOffset, colOffset] = SOURCE_OFFSET[direction];
  const row = Math.floor(blank / state.cols) + rowOffset;
  const col = (blank % state.cols) + colOffset;
  if (row < 0 || row >= state.rows || col < 0 || col >= state.cols) return state;
  return shiftToBlank(state, row * state.cols + col);
}

/**
 * Swaps the contents of two cells, which may hold the blank: not a move, but how the Lab arranges
 * any board. Two different cells inside the board give a new board; anything else returns `state`.
 */
export function swapCells(state: PuzzleState, a: number, b: number): PuzzleState {
  // Undefined for a cell outside the board, a negative one or a fraction alike.
  const [atA, atB] = [state.tiles[a], state.tiles[b]];
  if (a === b || atA === undefined || atB === undefined) return state;
  const tiles = state.tiles.map((tile, cell) => (cell === a ? atB : cell === b ? atA : tile));
  return { ...state, tiles };
}

/** Tiles that `move` would move: every tile in the blank's row and column, in board order. */
export function movableTiles(state: PuzzleState): readonly Tile[] {
  const { cols, tiles } = state;
  const blank = tiles.indexOf(BLANK);
  return tiles.filter(
    (tile, cell) =>
      tile !== BLANK &&
      (Math.floor(cell / cols) === Math.floor(blank / cols) || cell % cols === blank % cols),
  );
}

/**
 * Sum over all tiles of the rows plus columns between a tile and its goal cell; the blank does not
 * count. A lower bound on the moves left, used to reject too easy boards and, in stage 4, as the
 * solver's heuristic.
 */
export function manhattanDistance(state: PuzzleState): number {
  const { cols } = state;
  return state.tiles.reduce((sum, tile, cell) => {
    if (tile === BLANK) return sum;
    const goal = tile - 1;
    return (
      sum +
      Math.abs(Math.floor(cell / cols) - Math.floor(goal / cols)) +
      Math.abs((cell % cols) - (goal % cols))
    );
  }, 0);
}

/** True when tiles 1..n-1 are in order and the blank is in the last cell. */
export function isSolved(state: PuzzleState): boolean {
  const count = state.tiles.length;
  return state.tiles.every((tile, cell) => tile === (cell + 1) % count);
}

/**
 * Checks that an unknown value is a well-formed board: sizes 2..8 and tiles a permutation of
 * 0..rows*cols-1. Used for data from outside the core, such as saves and links. It does not
 * check solvability.
 */
export function isValid(value: unknown): value is PuzzleState {
  if (typeof value !== 'object' || value === null) return false;
  if (!('rows' in value && 'cols' in value && 'tiles' in value)) return false;
  const { rows, cols, tiles } = value;
  if (!isSize(rows) || !isSize(cols) || !Array.isArray(tiles)) return false;
  const list: readonly unknown[] = tiles;
  const count = rows * cols;
  return (
    list.length === count &&
    new Set(list).size === count &&
    list.every(
      (tile) => typeof tile === 'number' && Number.isInteger(tile) && tile >= 0 && tile < count,
    )
  );
}
