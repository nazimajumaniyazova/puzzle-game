import type { Direction, PuzzleState } from '../src/core/index';
import { createSolved, slide } from '../src/core/index';

const DIRECTIONS: readonly Direction[] = ['up', 'down', 'left', 'right'];

/** A board as one number in base rows*cols: fast to hash, and 9^9 still fits in a double. */
export const keyOf = (tiles: readonly number[]): number =>
  tiles.reduce((key, tile) => key * tiles.length + tile, 0);

/** The inverse of `keyOf` for a board of `count` cells. */
export const tilesOf = (key: number, count: number): number[] =>
  Array.from({ length: count }, (_, i) => Math.floor(key / count ** (count - 1 - i)) % count);

/**
 * Distance from the solved board to every reachable board, by breadth-first search. The exact
 * answer that heuristics and solvers are checked against on boards of up to 9 cells.
 */
export function distances(rows: number, cols: number): ReadonlyMap<number, number> {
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
