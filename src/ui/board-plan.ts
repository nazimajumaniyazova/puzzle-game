import type { Tile } from '../core/index';

/** Put `tile`'s node before `before`'s node, or at the end when `before` is null. */
export interface DomMove {
  readonly tile: Tile;
  readonly before: Tile | null;
}

/**
 * The DOM moves that turn the board's children from `current` into `next` order (0 is the blank).
 * The board is a CSS Grid, so DOM order is screen order (ADR-0003). Nodes on the longest run that
 * is already in the right relative order stay put; only the others move. A shift along a row then
 * moves just the blank, and a node that stays keeps its focus.
 */
export function planDomMoves(current: readonly Tile[], next: readonly Tile[]): readonly DomMove[] {
  const target = new Map(next.map((tile, index) => [tile, index]));
  const order = current.map((tile) => target.get(tile) ?? -1);

  // Longest increasing subsequence of target positions, O(n²): at most 64 cells.
  const length = order.map(() => 1);
  const previous = order.map(() => -1);
  let end = -1;
  order.forEach((value, i) => {
    for (let j = 0; j < i; j += 1) {
      const candidate = (length[j] ?? 0) + 1;
      if ((order[j] ?? 0) < value && candidate > (length[i] ?? 0)) {
        length[i] = candidate;
        previous[i] = j;
      }
    }
    if (end === -1 || (length[i] ?? 0) > (length[end] ?? 0)) end = i;
  });
  const keep = new Set<Tile>();
  for (let i = end; i !== -1; i = previous[i] ?? -1) {
    const tile = current[i];
    if (tile !== undefined) keep.add(tile);
  }

  // Right to left, so the node each move refers to is already in its final place.
  const moves: DomMove[] = [];
  for (let i = next.length - 1; i >= 0; i -= 1) {
    const tile = next[i];
    if (tile !== undefined && !keep.has(tile)) moves.push({ tile, before: next[i + 1] ?? null });
  }
  return moves;
}

interface Point {
  readonly left: number;
  readonly top: number;
}

/** FLIP "invert": the offset that puts a node moved to `last` back where it was (`first`). */
export function flipOffset(first: Point, last: Point): { readonly x: number; readonly y: number } {
  return { x: first.left - last.left, y: first.top - last.top };
}

/** The accessible name of a tile: its number first (the visible label), then its place. */
export function tileLabel(tile: Tile, index: number, cols: number): string {
  const row = Math.floor(index / cols) + 1;
  const column = (index % cols) + 1;
  return `${String(tile)}, row ${String(row)}, column ${String(column)}`;
}
