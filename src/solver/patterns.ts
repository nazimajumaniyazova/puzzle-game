import type { PuzzleState, Tile } from '../core/index';
import { neighborTable } from './grid';
import type { Estimator } from './heuristics';
import { read } from './heuristics';

/**
 * Exact distances for groups of tiles, each counted on its own (ADR-0004, option B). For every
 * placement of a group's tiles, its table holds the fewest moves _of those tiles_ that bring them
 * home, wherever the other tiles are. The groups share no tile, so the values add up to a lower
 * bound: no move is counted by two groups.
 */
export interface PatternDatabase {
  readonly rows: number;
  readonly cols: number;
  /** Disjoint groups that together hold every tile. */
  readonly groups: readonly (readonly Tile[])[];
  /**
   * One table per group. The index is the cells of the group's tiles as digits in base
   * rows·cols, the first tile lowest; placements with two tiles on one cell stay unused, which
   * doubles the size on 4×4 (1 MB a table) but lets a move update the index with one addition.
   */
  readonly tables: readonly Uint8Array[];
}

/**
 * The 5-5-5 split from ADR-0004: the left half of the top two rows, the right half, and the
 * rest. Tiles that block each other often share a group, which is what makes the split strong.
 */
export const FOUR_BY_FOUR_GROUPS: readonly (readonly Tile[])[] = [
  [1, 2, 5, 6, 9],
  [3, 4, 7, 8, 11],
  [10, 12, 13, 14, 15],
];

const UNSEEN = 255;

/**
 * A list of packed states. A layer of the 4×4 build holds up to a million, so the two lists
 * reuse typed buffers that double when full; growing plain arrays left about 200 MB of garbage.
 */
interface Queue {
  items: Int32Array;
  length: number;
}

function push(queue: Queue, value: number): void {
  if (queue.length === queue.items.length) {
    const items = new Int32Array(queue.items.length * 2);
    items.set(queue.items);
    queue.items = items;
  }
  queue.items[queue.length++] = value;
}

/**
 * Breadth-first search back from the solved board over the group's tiles and the blank, the
 * other tiles left out. Moving the blank over a left-out cell is free and moving a group tile
 * costs one, so each layer of the search is first closed over free moves; only then do paid
 * moves start the next layer. A state is packed into one number: the table index, plus the blank
 * as the top digit.
 */
function* buildTable(
  rows: number,
  cols: number,
  group: readonly Tile[],
): Generator<void, Uint8Array> {
  const size = rows * cols;
  const count = group.length;
  const neighbors = neighborTable(rows, cols);
  const powers = Array.from({ length: count + 1 }, (_, i) => size ** i);
  const blankPower = read(powers, count);
  const table = new Uint8Array(blankPower).fill(UNSEEN);
  const seen = new Uint8Array(size ** (count + 1));
  const cells = new Int8Array(count);
  /** For each cell, the index in `group` of the tile on it, or -1. */
  const occupant = new Int8Array(size).fill(-1);

  /** Unpacks `code` into `cells` and `occupant`; returns the blank. */
  const unpack = (code: number): number => {
    for (let i = 0; i < count; i++) {
      const cell = Math.floor(code / read(powers, i)) % size;
      cells[i] = cell;
      occupant[cell] = i;
    }
    return Math.floor(code / blankPower);
  };
  const clear = (): void => {
    for (const cell of cells) occupant[cell] = -1;
  };

  let start = (size - 1) * blankPower;
  group.forEach((tile, i) => (start += (tile - 1) * read(powers, i)));
  seen[start] = 1;
  let layer: Queue = { items: new Int32Array(1024), length: 0 };
  let next: Queue = { items: new Int32Array(1024), length: 0 };
  push(layer, start);
  for (let cost = 0; layer.length > 0; cost++) {
    // The layer grows while it is walked: free moves reach states of the same cost.
    for (let i = 0; i < layer.length; i++) {
      const code = read(layer.items, i);
      const blank = unpack(code);
      for (let k = 0; k < 4; k++) {
        const cell = read(neighbors, blank * 4 + k);
        if (cell < 0 || read(occupant, cell) >= 0) continue;
        const moved = code + (cell - blank) * blankPower;
        if (seen[moved] === 0) {
          seen[moved] = 1;
          push(layer, moved);
        }
      }
      clear();
    }
    for (let i = 0; i < layer.length; i++) {
      const code = read(layer.items, i);
      const blank = unpack(code);
      const index = code - blank * blankPower;
      if (read(table, index) === UNSEEN) table[index] = cost;
      for (let k = 0; k < 4; k++) {
        const cell = read(neighbors, blank * 4 + k);
        const tile = cell < 0 ? -1 : read(occupant, cell);
        if (tile < 0) continue;
        const moved = code + (blank - cell) * read(powers, tile) + (cell - blank) * blankPower;
        if (seen[moved] === 0) {
          seen[moved] = 1;
          push(next, moved);
        }
      }
      clear();
    }
    [layer, next] = [next, layer];
    next.length = 0;
    yield;
  }
  return table;
}

/**
 * Builds the tables for `groups` on a `rows`×`cols` board, pausing after each layer of each
 * breadth-first search, so the worker can answer requests in between. The groups must split the
 * tiles 1..rows·cols−1 between them: the search relies on an estimate of zero meaning solved. On
 * 4×4 with five tiles a group this takes a few seconds in about 70 steps, and up to 45 MB while it
 * runs.
 */
export function* patternDatabaseSteps(
  rows: number,
  cols: number,
  groups: readonly (readonly Tile[])[],
): Generator<void, PatternDatabase> {
  const tiles = groups.flat().sort((a, b) => a - b);
  if (tiles.length !== rows * cols - 1 || tiles.some((tile, i) => tile !== i + 1)) {
    throw new Error('Pattern groups must split the tiles between them');
  }
  const tables: Uint8Array[] = [];
  for (const group of groups) tables.push(yield* buildTable(rows, cols, group));
  return { rows, cols, groups, tables };
}

/** `patternDatabaseSteps` run to the end at once. */
export function buildPatternDatabase(
  rows: number,
  cols: number,
  groups: readonly (readonly Tile[])[],
): PatternDatabase {
  const steps = patternDatabaseSteps(rows, cols, groups);
  for (;;) {
    const step = steps.next();
    if (step.done === true) return step.value;
  }
}

/** The index of a group's table entry; `cellOf[tile]` is a tile's cell. */
function indexOf(group: readonly Tile[], cellOf: Int8Array): number {
  let index = 0;
  for (let i = group.length - 1; i >= 0; i--) {
    index = index * cellOf.length + read(cellOf, read(group, i));
  }
  return index;
}

/** Where each tile is: index = tile, value = cell. */
function cellsOf(tiles: ArrayLike<number>): Int8Array {
  const cellOf = new Int8Array(tiles.length);
  Array.from(tiles).forEach((tile, cell) => (cellOf[tile] = cell));
  return cellOf;
}

/** A lower bound on the moves needed to solve `state`, a board of the database's size. */
export function patternEstimate(db: PatternDatabase, state: PuzzleState): number {
  const cellOf = cellsOf(state.tiles);
  return db.groups.reduce(
    (sum, group, i) => sum + read(db.tables[i] ?? new Uint8Array(), indexOf(group, cellOf)),
    0,
  );
}

interface Part {
  readonly table: Uint8Array;
  /** The current index into `table`, kept up to date move by move. */
  index: number;
  value: number;
}

/**
 * The pattern estimate for IDA*'s board `tiles`. A move changes one tile's cell, so one group's
 * index changes by (to − from) times that tile's digit weight; the new entry is read and the old
 * one saved for `undo`.
 */
export function patternEstimator(db: PatternDatabase, tiles: Uint8Array): Estimator {
  const size = tiles.length;
  const cellOf = cellsOf(tiles);
  /** The index in `parts` of each tile's group, and the tile's weight in that group's index. */
  const groupOf = new Int8Array(size);
  const weight = new Int32Array(size);
  const parts: Part[] = db.groups.map((group, i) => {
    group.forEach((tile, digit) => {
      groupOf[tile] = i;
      weight[tile] = size ** digit;
    });
    const table = db.tables[i] ?? new Uint8Array();
    const index = indexOf(group, cellOf);
    return { table, index, value: read(table, index) };
  });
  // Old values, one a move, as a stack; written by index to skip `push` and `pop` in the search.
  const saved: number[] = [];
  let top = 0;
  return {
    initial: parts.reduce((sum, part) => sum + part.value, 0),
    move(tile, from, to) {
      const part = parts[read(groupOf, tile)];
      if (part === undefined) return 0;
      const old = part.value;
      saved[top++] = old;
      part.index += (to - from) * read(weight, tile);
      part.value = read(part.table, part.index);
      return part.value - old;
    },
    undo(tile, from, to) {
      const part = parts[read(groupOf, tile)];
      if (part === undefined) return;
      part.index -= (to - from) * read(weight, tile);
      part.value = read(saved, --top);
    },
  };
}
