import { fc, test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import {
  createGame,
  dailyPuzzle,
  encodePuzzle,
  fromSave,
  gameReducer,
  isSolvable,
  isSolved,
  msUntilNextDay,
  toSave,
  utcDay,
} from './index';

const DAY_MS = 86_400_000;
/** 9999-12-31T23:59:59.999Z: the last moment with a four-digit year. */
const LAST_MS = 253_402_300_799_999;

describe('utcDay', () => {
  it.each([
    [0, '1970-01-01'],
    [DAY_MS - 1, '1970-01-01'],
    [951_782_400_000, '2000-02-29'],
    [1_709_164_800_000, '2024-02-29'],
    [4_107_542_400_000, '2100-03-01'],
    [1_798_761_599_999, '2026-12-31'],
    [1_798_761_600_000, '2027-01-01'],
  ])('reads %i as %s', (ms, day) => {
    expect(utcDay(ms)).toBe(day);
  });

  // The core may not read Date; the test may, to check the arithmetic against the platform.
  test.prop([fc.integer({ min: 0, max: LAST_MS })])('agrees with Date in UTC', (ms) => {
    expect(utcDay(ms)).toBe(new Date(ms).toISOString().slice(0, 10));
  });
});

describe('msUntilNextDay', () => {
  it('counts down to midnight UTC', () => {
    expect(msUntilNextDay(0)).toBe(DAY_MS);
    expect(msUntilNextDay(DAY_MS - 1)).toBe(1);
    expect(msUntilNextDay(1_798_761_590_000)).toBe(10_000);
  });

  test.prop([fc.integer({ min: 0, max: LAST_MS - DAY_MS })])(
    'ends exactly when the day changes',
    (ms) => {
      const wait = msUntilNextDay(ms);
      expect(wait).toBeGreaterThan(0);
      expect(wait).toBeLessThanOrEqual(DAY_MS);
      expect(utcDay(ms + wait - 1)).toBe(utcDay(ms));
      expect(utcDay(ms + wait)).not.toBe(utcDay(ms));
    },
  );
});

describe('dailyPuzzle', () => {
  // Every player gets this board on that day. If this test fails, yesterday's results no longer
  // match their boards: the seed text and the generator are a promise (ADR-0002).
  it('gives the same board for a day on every device, in every release', () => {
    expect(encodePuzzle(dailyPuzzle('2026-12-01'))).toBe('4x4.AHKDMJIFBNCGLPOE');
  });

  it('is a 4×4 board that can be solved and is not solved yet', () => {
    const board = dailyPuzzle('2026-12-12');
    expect([board.rows, board.cols]).toEqual([4, 4]);
    expect(isSolvable(board)).toBe(true);
    expect(isSolved(board)).toBe(false);
  });

  it('gives a different board every day for years', () => {
    const days = Array.from({ length: 3 * 366 }, (_, i) => utcDay(1_767_225_600_000 + i * DAY_MS));
    const boards = new Set(days.map((day) => encodePuzzle(dailyPuzzle(day))));
    expect(boards.size).toBe(days.length);
  });
});

describe('a daily game', () => {
  const board = dailyPuzzle('2026-12-01');

  it('keeps its day from a new game', () => {
    const game = gameReducer(createGame(board, 'classic'), {
      type: 'newGame',
      board,
      mode: 'daily',
      day: '2026-12-01',
      now: 0,
    });
    expect(game).toMatchObject({ mode: 'daily', day: '2026-12-01' });
  });

  it('keeps its day through moves and a save', () => {
    const moved = gameReducer(createGame(board, 'daily', '2026-12-01'), {
      type: 'slide',
      direction: board.tiles.indexOf(0) % 4 === 3 ? 'right' : 'left',
      now: 1000,
    });
    expect(moved.day).toBe('2026-12-01');
    const loaded = fromSave(JSON.parse(JSON.stringify(toSave(moved, 2000))));
    expect(loaded.ok && loaded.state.day).toBe('2026-12-01');
  });

  it.each([
    ['a daily game without a day', undefined],
    ['a day that is not a date', '1 December'],
  ])('refuses a save with %s', (_, day) => {
    const save = { ...toSave(createGame(board, 'daily', '2026-12-01'), 0), day };
    expect(fromSave(JSON.parse(JSON.stringify(save)))).toEqual({ ok: false });
  });

  it('refuses a day on a game of another mode', () => {
    const save = { ...toSave(createGame(board, 'classic'), 0), day: '2026-12-01' };
    expect(fromSave(save)).toEqual({ ok: false });
  });
});
