import { describe, expect, it } from 'vitest';

import { distances, tilesOf } from '../../test/distances';
import { solveOptimal } from './ida';
import { buildPatternDatabase, patternEstimate } from './patterns';

// The 4×4 tables are too large to check against every board, so the same builder runs on small
// boards, where breadth-first search knows every distance: the estimate must never exceed it,
// and IDA* with the tables must still find shortest solutions.
const CASES = [
  {
    rows: 3,
    cols: 3,
    groups: [
      [1, 2, 3, 4],
      [5, 6, 7, 8],
    ],
    every: 97,
  },
  {
    rows: 2,
    cols: 4,
    groups: [
      [1, 2, 5],
      [3, 4, 6, 7],
    ],
    every: 5,
  },
] as const;

const TIMEOUT_MS = 120_000;

describe.each(CASES)('$rows×$cols', ({ rows, cols, groups, every }) => {
  const db = buildPatternDatabase(rows, cols, groups);

  it(
    'never overestimates',
    () => {
      const failures: string[] = [];
      for (const [key, distance] of distances(rows, cols)) {
        const tiles = tilesOf(key, rows * cols);
        const value = patternEstimate(db, { rows, cols, tiles });
        if (value > distance && failures.length < 5)
          failures.push(`${tiles.join(' ')}: ${String(value)}`);
      }
      expect(failures).toEqual([]);
    },
    TIMEOUT_MS,
  );

  it(
    'lets IDA* find solutions exactly as long as the breadth-first distance',
    () => {
      const failures: string[] = [];
      let index = 0;
      for (const [key, distance] of distances(rows, cols)) {
        if (index++ % every !== 0) continue;
        const tiles = tilesOf(key, rows * cols);
        const result = solveOptimal({ rows, cols, tiles }, { patterns: db });
        const length = result.status === 'solved' ? result.moves.length : -1;
        if (length !== distance && failures.length < 5)
          failures.push(`${tiles.join(' ')}: ${String(length)}`);
      }
      expect(failures).toEqual([]);
    },
    TIMEOUT_MS,
  );
});
