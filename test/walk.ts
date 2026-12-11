import { fc } from '@fast-check/vitest';

import type { Direction, PuzzleState } from '../src/core/index';
import type { Estimator } from '../src/solver/heuristics';
import { direction } from './arbitraries';

/** A step of a search: the blank moves one way, or the latest move is taken back. */
export type WalkStep = Direction | 'undo';

export const walkSteps: fc.Arbitrary<WalkStep[]> = fc.array(
  fc.oneof(direction, fc.constant('undo' as const)),
  { maxLength: 80 },
);

const OFFSETS: Readonly<Record<Direction, readonly [number, number]>> = {
  up: [-1, 0],
  down: [1, 0],
  left: [0, -1],
  right: [0, 1],
};

/**
 * Plays `steps` on a copy of `start` as IDA* does: a tile moves into the blank and the estimator
 * hears of it, or the latest move is taken back. After every step the estimator's running value
 * must equal `fresh` of the board, computed from scratch; returns the steps where it did not.
 */
export function walkEstimator(
  start: PuzzleState,
  create: (tiles: Uint8Array) => Estimator,
  fresh: (state: PuzzleState) => number,
  steps: readonly WalkStep[],
): string[] {
  const { rows, cols } = start;
  const tiles = Uint8Array.from(start.tiles);
  const estimator = create(tiles);
  let value = estimator.initial;
  const made: { tile: number; from: number; to: number; change: number }[] = [];
  const failures: string[] = [];
  const check = (step: number, name: string): void => {
    const expected = fresh({ rows, cols, tiles: [...tiles] });
    if (value !== expected)
      failures.push(`${String(step)} ${name}: ${String(value)}≠${String(expected)}`);
  };

  check(-1, 'start');
  steps.forEach((step, index) => {
    if (step === 'undo') {
      const last = made.pop();
      if (last === undefined) return;
      tiles[last.from] = last.tile;
      tiles[last.to] = 0;
      value -= last.change;
      estimator.undo(last.tile, last.from, last.to);
    } else {
      const to = tiles.indexOf(0);
      const [dr, dc] = OFFSETS[step];
      const row = Math.floor(to / cols) + dr;
      const col = (to % cols) + dc;
      if (row < 0 || row >= rows || col < 0 || col >= cols) return;
      const from = row * cols + col;
      const tile = tiles[from] ?? 0;
      tiles[to] = tile;
      tiles[from] = 0;
      const change = estimator.move(tile, from, to);
      value += change;
      made.push({ tile, from, to, change });
    }
    check(index, step);
  });
  return failures;
}
