import type { PuzzleState, Tile } from '../core/index';
import { isSolvable } from '../core/index';
import { neighborTable } from './grid';
import { read } from './heuristics';
import { solveOptimal } from './ida';

/** The outcome of the constructive solver. `moves` are tiles to move one step each, in order. */
export type ConstructiveResult =
  | { readonly status: 'solved'; readonly moves: readonly Tile[] }
  | { readonly status: 'unsolvable' };

/** The board while it is being solved, changed in place as moves are made. */
interface Work {
  readonly size: number;
  readonly tiles: Uint8Array;
  /** 1 for cells whose tile is placed for good; the blank never enters them again. */
  readonly locked: Uint8Array;
  readonly neighbors: Int8Array;
  readonly moves: Tile[];
  blank: number;
}

/** Slides the tile at `cell`, a neighbor of the blank, into the blank. */
function slideInto(work: Work, cell: number): void {
  const tile = read(work.tiles, cell);
  work.tiles[work.blank] = tile;
  work.tiles[cell] = 0;
  work.blank = cell;
  work.moves.push(tile);
}

/** One tile or two, tracked together. */
type Few = readonly [number] | readonly [number, number];

/**
 * Brings `tracked` tiles to the `targets` cells, in the same order, by the fewest moves.
 * Breadth-first search runs over where those tiles and the blank are, and the blank never enters
 * a locked cell. Tracking the last two tiles of a line together avoids the known dead end of
 * placing them one by one, where the last tile ends up trapped in the corner behind the other.
 */
function bring(work: Work, tracked: Few, targets: Few): void {
  const { size, tiles, locked, neighbors } = work;
  const count = tracked.length;
  const [first, second = -1] = targets;
  // The state is (tracked tiles' cells, blank cell) as one number in base `size`.
  const state = Int32Array.from([...tracked.map((tile) => tiles.indexOf(tile)), work.blank]);
  const encode = (): number => state.reduce((key, cell) => key * size + cell, 0);
  const decode = (key: number): void => {
    for (let i = count; i >= 0; i--) {
      state[i] = key % size;
      key = Math.floor(key / size);
    }
  };

  const total = size ** (count + 1);
  const parent = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);
  const start = encode();
  parent[start] = start;
  queue[0] = start;
  let goal = -1;
  for (let head = 0, tail = 1; head < tail && goal === -1; head++) {
    const key = read(queue, head);
    decode(key);
    if (read(state, 0) === first && (count === 1 || read(state, 1) === second)) goal = key;
    const blank = read(state, count);
    for (let k = 0; k < 4 && goal === -1; k++) {
      const cell = read(neighbors, blank * 4 + k);
      if (cell < 0 || read(locked, cell) === 1) continue;
      // The blank moves to `cell`; a tracked tile there moves to where the blank was.
      for (let i = 0; i < count; i++) if (read(state, i) === cell) state[i] = blank;
      state[count] = cell;
      const next = encode();
      if (read(parent, next) === -1) {
        parent[next] = key;
        queue[tail++] = next;
      }
      decode(key);
    }
  }
  // Every board reaching this point is solvable, and the order of lines in `solveConstructive`
  // always leaves room to maneuver, so the goal is always found.
  if (goal === -1) throw new Error('A placement that must exist was not found');

  const path: number[] = [];
  for (let key = goal; key !== start; key = read(parent, key)) path.push(key % size);
  for (const cell of path.reverse()) slideInto(work, cell);
}

/** Places a row or a column, given its cells in order, and locks it. */
function placeLine(work: Work, cells: readonly number[]): void {
  const last = cells.length - 2;
  cells.forEach((cell, i) => {
    if (i >= last) return;
    bring(work, [cell + 1], [cell]);
    work.locked[cell] = 1;
  });
  const [before = 0, end = 0] = cells.slice(last);
  // The classic setup: the last tile waits in its neighbor's cell. It is only a head start, so
  // the search for the pair that follows explores a few moves instead of the whole board.
  const placed = read(work.tiles, before) === before + 1 && read(work.tiles, end) === end + 1;
  if (!placed) bring(work, [end + 1], [before]);
  bring(work, [before + 1, end + 1], [before, end]);
  work.locked[before] = 1;
  work.locked[end] = 1;
}

/** Solves the remaining region of at most 3×3 optimally with IDA*, as a board of its own. */
function finishRegion(work: Work, state: PuzzleState, top: number, left: number): void {
  const { rows, cols } = state;
  const height = rows - top;
  const width = cols - left;
  const toRegion = (tile: Tile): Tile =>
    tile === 0 ? 0 : (Math.floor((tile - 1) / cols) - top) * width + ((tile - 1) % cols) - left + 1;
  const fromRegion = (tile: Tile): Tile =>
    (Math.floor((tile - 1) / width) + top) * cols + ((tile - 1) % width) + left + 1;
  const tiles = Array.from({ length: height * width }, (_, i) =>
    toRegion(read(work.tiles, (Math.floor(i / width) + top) * cols + (i % width) + left)),
  );
  const result = solveOptimal({ rows: height, cols: width, tiles });
  // Placed tiles are in place and every move keeps solvability, so the region is solvable.
  if (result.status !== 'solved') throw new Error('The rest of a solvable board was unsolvable');
  for (const tile of result.moves) work.moves.push(fromRegion(tile));
}

/**
 * Solves any board up to 8×8 quickly, but not optimally: while the unsolved region is larger
 * than 3×3, it places its top row or, if the region is wider than tall, its left column, which
 * leaves a smaller region. The last region of at most 3×3 is solved optimally. A row is placed
 * only while the region is at least 4 tall, and a column only while it is at least 4 wide, so
 * there is always room to bring tiles in without disturbing placed ones (ADR-0004).
 */
export function solveConstructive(state: PuzzleState): ConstructiveResult {
  if (!isSolvable(state)) return { status: 'unsolvable' };
  const { rows, cols } = state;
  const work: Work = {
    size: rows * cols,
    tiles: Uint8Array.from(state.tiles),
    locked: new Uint8Array(rows * cols),
    neighbors: neighborTable(rows, cols),
    moves: [],
    blank: state.tiles.indexOf(0),
  };
  let top = 0;
  let left = 0;
  while (rows - top > 3 || cols - left > 3) {
    if (rows - top >= cols - left) {
      placeLine(
        work,
        Array.from({ length: cols - left }, (_, i) => top * cols + left + i),
      );
      top++;
    } else {
      placeLine(
        work,
        Array.from({ length: rows - top }, (_, i) => (top + i) * cols + left),
      );
      left++;
    }
  }
  finishRegion(work, state, top, left);
  return { status: 'solved', moves: work.moves };
}
