import { fc, test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import type { Rng } from './index';
import { createRng } from './index';

const take = (rng: Rng, count: number): number[] => Array.from({ length: count }, () => rng.next());

describe('createRng', () => {
  it('turns number seeds into their string form', () => {
    expect(take(createRng(42), 5)).toEqual(take(createRng('42'), 5));
  });

  it('gives different sequences for nearby seeds', () => {
    expect(take(createRng('day-1'), 5)).not.toEqual(take(createRng('day-2'), 5));
  });

  // Every seeded board depends on these numbers (the daily puzzle in stage 5). If this test fails,
  // the generator changed: that needs a new ADR, not an updated expectation (see ADR-0002).
  it('keeps producing the same numbers for a fixed seed', () => {
    expect(take(createRng('puzzle'), 3)).toMatchInlineSnapshot(`
      [
        0.9584734223317355,
        0.9790316103026271,
        0.5619210035074502,
      ]
    `);
  });

  it('spreads values evenly over [0, 1)', () => {
    const rng = createRng('buckets');
    const buckets = Array.from({ length: 10 }, () => 0);
    for (let i = 0; i < 100_000; i++) {
      const bucket = Math.floor(rng.next() * 10);
      buckets[bucket] = (buckets[bucket] ?? 0) + 1;
    }
    // 10,000 expected per bucket; a fair generator stays within ±5% here with near certainty.
    for (const count of buckets) expect(Math.abs(count - 10_000)).toBeLessThan(500);
  });
});

describe('properties', () => {
  test.prop([fc.string()])('the same seed gives the same sequence', (seed) => {
    expect(take(createRng(seed), 20)).toEqual(take(createRng(seed), 20));
  });

  test.prop([fc.oneof(fc.string(), fc.integer())])('values stay in [0, 1)', (seed) => {
    for (const value of take(createRng(seed), 50)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});
