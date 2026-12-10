import { expect } from 'vitest';

import type { PuzzleState, Tile } from '../src/core/index';
import { move } from '../src/core/index';

/** Plays `moves` one by one, failing on any move that is not a single step into the blank. */
export function replay(state: PuzzleState, moves: readonly Tile[]): PuzzleState {
  return moves.reduce((current, tile) => {
    const cell = current.tiles.indexOf(tile);
    const blank = current.tiles.indexOf(0);
    const rows = Math.abs(Math.floor(cell / current.cols) - Math.floor(blank / current.cols));
    const cols = Math.abs((cell % current.cols) - (blank % current.cols));
    expect(rows + cols, `tile ${String(tile)} is next to the blank`).toBe(1);
    return move(current, tile);
  }, state);
}
