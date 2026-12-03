import { describe, expect, it } from 'vitest';

import type { Direction, PuzzleState } from './index';
import { createSolved, isSolvable, slide } from './index';

// Proof by exhaustion: for every board up to 9 cells, isSolvable agrees with what breadth-first
// search can actually reach from the solved board. The expected numbers were computed beforehand
// by an independent script; the test has to reproduce them exactly.
const SIZES = [
  { rows: 2, cols: 2, permutations: 24, reachable: 12, maxDistance: 6 },
  { rows: 2, cols: 3, permutations: 720, reachable: 360, maxDistance: 21 },
  { rows: 3, cols: 2, permutations: 720, reachable: 360, maxDistance: 21 },
  { rows: 2, cols: 4, permutations: 40_320, reachable: 20_160, maxDistance: 36 },
  { rows: 4, cols: 2, permutations: 40_320, reachable: 20_160, maxDistance: 36 },
  { rows: 3, cols: 3, permutations: 362_880, reachable: 181_440, maxDistance: 31 },
] as const;

const DIRECTIONS: readonly Direction[] = ['up', 'down', 'left', 'right'];

// 3×3 takes about a second locally; the margin is for slow CI runners.
const TIMEOUT_MS = 60_000;

/** A board as one number in base rows*cols: fast to hash, and 9^9 still fits in a double. */
const keyOf = (tiles: readonly number[]): number =>
  tiles.reduce((key, tile) => key * tiles.length + tile, 0);

/** Distance from the solved board to every reachable board, by breadth-first search. */
function distances(rows: number, cols: number): ReadonlyMap<number, number> {
  const solved = createSolved(rows, cols);
  const seen = new Map([[keyOf(solved.tiles), 0]]);
  let frontier: PuzzleState[] = [solved];
  for (let distance = 1; frontier.length > 0; distance++) {
    const next: PuzzleState[] = [];
    for (const state of frontier) {
      for (const dir of DIRECTIONS) {
        const neighbor = slide(state, dir);
        const key = keyOf(neighbor.tiles);
        if (!seen.has(key)) {
          seen.set(key, distance);
          next.push(neighbor);
        }
      }
    }
    frontier = next;
  }
  return seen;
}

/** Calls `visit` with every permutation of 0..n-1 (Heap's algorithm, one array reused). */
function forEachPermutation(n: number, visit: (tiles: readonly number[]) => void): void {
  const tiles = Array.from({ length: n }, (_, i) => i);
  const counters = Array.from({ length: n }, () => 0);
  visit(tiles);
  let i = 1;
  while (i < n) {
    const counter = counters[i] ?? 0;
    if (counter < i) {
      const j = i % 2 === 0 ? 0 : counter;
      [tiles[i], tiles[j]] = [tiles[j] ?? 0, tiles[i] ?? 0];
      visit(tiles);
      counters[i] = counter + 1;
      i = 1;
    } else {
      counters[i] = 0;
      i++;
    }
  }
}

describe.each(SIZES)('$rows×$cols', ({ rows, cols, permutations, reachable, maxDistance }) => {
  let cached: ReadonlyMap<number, number> | undefined;
  const reach = (): ReadonlyMap<number, number> => (cached ??= distances(rows, cols));

  it(
    'reaches exactly half of all permutations',
    () => {
      expect(reach().size).toBe(reachable);
      expect(reachable * 2).toBe(permutations);
    },
    TIMEOUT_MS,
  );

  it('has the expected maximum distance', () => {
    // reduce, not Math.max(...values): 181,440 arguments overflow the call stack.
    expect([...reach().values()].reduce((a, b) => Math.max(a, b), 0)).toBe(maxDistance);
  });

  it(
    'isSolvable matches reachability on every permutation',
    () => {
      let visited = 0;
      const mismatches: string[] = [];
      forEachPermutation(rows * cols, (tiles) => {
        visited++;
        const solvable = isSolvable({ rows, cols, tiles });
        if (solvable !== reach().has(keyOf(tiles)) && mismatches.length < 5) {
          mismatches.push(tiles.join(' '));
        }
      });
      expect(visited).toBe(permutations);
      expect(mismatches).toEqual([]);
    },
    TIMEOUT_MS,
  );
});

describe('3×3 hardest positions', () => {
  it(
    'are exactly two, both 31 moves away',
    () => {
      const hardest = [...distances(3, 3)].filter(([, distance]) => distance === 31);
      const boards = hardest.map(([key]) =>
        Array.from({ length: 9 }, (_, i) => Math.floor(key / 9 ** (8 - i)) % 9),
      );
      expect(boards).toHaveLength(2);
      expect(boards).toEqual(
        expect.arrayContaining([
          [6, 4, 7, 8, 5, 0, 3, 2, 1],
          [8, 6, 7, 2, 5, 4, 3, 0, 1],
        ]),
      );
    },
    TIMEOUT_MS,
  );
});
