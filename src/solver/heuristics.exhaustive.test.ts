import { describe, expect, it } from 'vitest';

import { distances, tilesOf } from '../../test/distances';
import { estimate } from './heuristics';

// Proof by exhaustion that the estimate is admissible, which is what makes IDA* optimal: on
// every reachable board of up to 9 cells it never exceeds the true distance found by
// breadth-first search.
const SIZES = [
  { rows: 2, cols: 3 },
  { rows: 3, cols: 2 },
  { rows: 2, cols: 4 },
  { rows: 4, cols: 2 },
  { rows: 3, cols: 3 },
] as const;

// 3×3 takes a few seconds locally; the margin is for slow CI runners.
const TIMEOUT_MS = 60_000;

describe.each(SIZES)('$rows×$cols', ({ rows, cols }) => {
  it(
    'never overestimates, and has the parity of the true distance',
    () => {
      const failures: string[] = [];
      for (const [key, distance] of distances(rows, cols)) {
        const tiles = tilesOf(key, rows * cols);
        const value = estimate({ rows, cols, tiles });
        // Each move changes Manhattan distance by one and linear conflict is even, so the
        // estimate and the distance always differ by an even number. IDA* relies on it.
        const ok = value <= distance && (distance - value) % 2 === 0;
        if (!ok && failures.length < 5) failures.push(`${tiles.join(' ')}: ${String(value)}`);
      }
      expect(failures).toEqual([]);
    },
    TIMEOUT_MS,
  );
});
