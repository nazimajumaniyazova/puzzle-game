import { fc, test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import type { Records, Streak } from './index';
import { currentStreak, extendStreak, solvedCount, stars } from './index';

const DAY_MS = 86_400_000;
/** 2026-12-17 at noon UTC. */
const NOON = Date.UTC(2026, 11, 17, 12);

describe('stars', () => {
  it('gives three for the optimum, two within half as many again, one beyond', () => {
    expect(stars(10, 10)).toBe(3);
    expect(stars(11, 10)).toBe(2);
    expect(stars(15, 10)).toBe(2);
    expect(stars(16, 10)).toBe(1);
  });

  test.prop([fc.integer({ min: 1, max: 200 }), fc.integer({ min: 0, max: 400 })])(
    'never gives more for more moves',
    (optimum, extra) => {
      expect(stars(optimum + extra + 1, optimum)).toBeLessThanOrEqual(
        stars(optimum + extra, optimum),
      );
    },
  );
});

describe('solvedCount', () => {
  it('adds up the solved games of every mode and size', () => {
    const records: Records = {
      classic: {
        '3x3': { timeMs: 1, moves: 1, solved: 2 },
        '4x4': { timeMs: 1, moves: 1, solved: 5 },
      },
      daily: { '4x4': { timeMs: 1, moves: 1, solved: 1 } },
    };
    expect(solvedCount(records)).toBe(8);
    expect(solvedCount({})).toBe(0);
  });
});

describe('extendStreak and currentStreak', () => {
  it('start a streak with today’s daily puzzle', () => {
    expect(extendStreak(undefined, '2026-12-17', NOON)).toEqual({ day: '2026-12-17', days: 1 });
  });

  it('add a day when yesterday’s puzzle was solved too', () => {
    const streak: Streak = { day: '2026-12-16', days: 4 };
    expect(extendStreak(streak, '2026-12-17', NOON)).toEqual({ day: '2026-12-17', days: 5 });
  });

  it('start over after a missed day', () => {
    const streak: Streak = { day: '2026-12-15', days: 4 };
    expect(extendStreak(streak, '2026-12-17', NOON)).toEqual({ day: '2026-12-17', days: 1 });
  });

  it('count a day once, and only for the puzzle of that day', () => {
    const streak: Streak = { day: '2026-12-17', days: 2 };
    expect(extendStreak(streak, '2026-12-17', NOON)).toBe(streak);
    expect(extendStreak(streak, '2026-12-16', NOON)).toBe(streak);
    expect(extendStreak(undefined, '2026-12-16', NOON)).toBeUndefined();
  });

  it('cross a month and a year', () => {
    const newYear = Date.UTC(2027, 0, 1, 0, 0, 1);
    expect(extendStreak({ day: '2026-12-31', days: 3 }, '2027-01-01', newYear)).toEqual({
      day: '2027-01-01',
      days: 4,
    });
  });

  it('show a streak until a whole day passes without the puzzle', () => {
    const streak: Streak = { day: '2026-12-17', days: 3 };
    expect(currentStreak(streak, NOON)).toBe(3);
    expect(currentStreak(streak, NOON + DAY_MS)).toBe(3);
    expect(currentStreak(streak, NOON + 2 * DAY_MS)).toBe(0);
    expect(currentStreak(undefined, NOON)).toBe(0);
  });
});
