import { describe, expect, it } from 'vitest';

import { distances, tilesOf } from '../../test/distances';
import { solveOptimal } from './ida';

// IDA* must find a shortest solution, so its length must equal the breadth-first distance. All
// reachable 2×3 and 3×2 boards are checked. On 2×4, 4×2 and 3×3 a fixed sample (every 5th or
// every 97th board, about 4,000 and 1,900) plus the hardest boards keeps the run within seconds:
// on two-row boards the estimate is weak and solving all 20,160 takes 8 s each.
const SIZES = [
  { rows: 2, cols: 3, every: 1, hardest: 21 },
  { rows: 3, cols: 2, every: 1, hardest: 21 },
  { rows: 2, cols: 4, every: 5, hardest: 36 },
  { rows: 4, cols: 2, every: 5, hardest: 36 },
  { rows: 3, cols: 3, every: 97, hardest: 31 },
] as const;

const TIMEOUT_MS = 120_000;

describe.each(SIZES)('$rows×$cols', ({ rows, cols, every, hardest }) => {
  it(
    'finds solutions exactly as long as the breadth-first distance',
    () => {
      const failures: string[] = [];
      let checked = 0;
      let index = 0;
      for (const [key, distance] of distances(rows, cols)) {
        const sampled = index++ % every === 0 || distance === hardest;
        if (!sampled) continue;
        checked++;
        const tiles = tilesOf(key, rows * cols);
        const result = solveOptimal({ rows, cols, tiles });
        const length = result.status === 'solved' ? result.moves.length : -1;
        if (length !== distance && failures.length < 5) {
          failures.push(`${tiles.join(' ')}: ${String(length)} instead of ${String(distance)}`);
        }
      }
      expect(checked).toBeGreaterThan(300);
      expect(failures).toEqual([]);
    },
    TIMEOUT_MS,
  );
});
