import { describe, expect, it } from 'vitest';

import { forEachPermutation } from '../../test/permutations';
import { isSolvable } from './index';
import { fixParity } from './shuffle';

// ADR-0002 claims the parity fix keeps boards uniform: it maps exactly two permutations (the
// board itself and one unsolvable board) onto every solvable board. Checked on every permutation.
describe.each([
  { rows: 2, cols: 2, solvable: 12 },
  { rows: 2, cols: 3, solvable: 360 },
  { rows: 3, cols: 2, solvable: 360 },
  { rows: 2, cols: 4, solvable: 20_160 },
  { rows: 4, cols: 2, solvable: 20_160 },
  { rows: 3, cols: 3, solvable: 181_440 },
])('$rows×$cols', ({ rows, cols, solvable }) => {
  it('maps exactly two permutations onto each solvable board', () => {
    const hits = new Map<string, number>();
    let unsolvableResults = 0;
    forEachPermutation(rows * cols, (tiles) => {
      const fixed = fixParity({ rows, cols, tiles });
      if (!isSolvable(fixed)) unsolvableResults++;
      const key = fixed.tiles.join(',');
      hits.set(key, (hits.get(key) ?? 0) + 1);
    });
    expect(unsolvableResults).toBe(0);
    expect(hits.size).toBe(solvable);
    expect(new Set(hits.values())).toEqual(new Set([2]));
  }, 60_000);
});
