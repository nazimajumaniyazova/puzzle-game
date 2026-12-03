/** A tile number: 1..rows*cols-1, and 0 for the blank. */
export type Tile = number;

/** The direction a tile travels, not the direction the blank moves. */
export type Direction = 'up' | 'down' | 'left' | 'right';

/**
 * A board in row-major order. The core supports 2..8 rows and columns, including rectangles:
 * the even-width solvability rule depends on rows, and only rectangles show a rows/cols mix-up.
 */
export interface PuzzleState {
  readonly rows: number;
  readonly cols: number;
  /** A permutation of 0..rows*cols-1; index = cell, value = tile. */
  readonly tiles: readonly Tile[];
}
