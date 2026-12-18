import { fc, test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import type { GameMode, GameState, Records } from './index';
import {
  bestMoves,
  createGame,
  createSolved,
  gameReducer,
  recordsFromSave,
  recordsToSave,
  recordWin,
  slide,
} from './index';

/** A won game with the given result; the reducer makes it solved, the fields set the result. */
function won(
  size: number,
  timeMs: number,
  moves: number,
  extra: { readonly mode?: GameMode; readonly assisted?: boolean } = {},
): GameState {
  const nearlySolved = slide(createSolved(size, size), 'right');
  const game = createGame(nearlySolved, extra.mode ?? 'classic');
  const solved = gameReducer(game, { type: 'slide', direction: 'left', now: 0 });
  return { ...solved, accumulatedMs: timeMs, moves, assisted: extra.assisted ?? false };
}

/** A JSON round trip, as through localStorage. */
const throughStorage = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

describe('recordWin', () => {
  it('keeps the first win as the best, counts it and marks both bests as new', () => {
    const result = recordWin({}, won(4, 90_000, 120));
    expect(result).toEqual({
      records: { classic: { '4x4': { timeMs: 90_000, moves: 120, solved: 1 } } },
      counted: true,
      best: { timeMs: 90_000, moves: 120, solved: 1 },
      newTime: true,
      newMoves: true,
    });
  });

  it('keeps the best time and the fewest moves apart, and counts every win', () => {
    const first = recordWin({}, won(4, 90_000, 120)).records;
    const result = recordWin(first, won(4, 60_000, 150));
    expect(result.best).toEqual({ timeMs: 60_000, moves: 120, solved: 2 });
    expect(result.newTime).toBe(true);
    expect(result.newMoves).toBe(false);
  });

  it('does not call an equal result a new best', () => {
    const first = recordWin({}, won(3, 30_000, 40)).records;
    const result = recordWin(first, won(3, 30_000, 40));
    expect(result.newTime).toBe(false);
    expect(result.newMoves).toBe(false);
    expect(result.best?.solved).toBe(2);
  });

  it('keeps each board size on its own', () => {
    const three = recordWin({}, won(3, 30_000, 40)).records;
    const result = recordWin(three, won(4, 90_000, 120));
    expect(result.records).toEqual({
      classic: {
        '3x3': { timeMs: 30_000, moves: 40, solved: 1 },
        '4x4': { timeMs: 90_000, moves: 120, solved: 1 },
      },
    });
    expect(result.newTime).toBe(true);
  });

  it('keeps the daily puzzle apart from classic games', () => {
    const classic = recordWin({}, won(4, 30_000, 40)).records;
    const result = recordWin(classic, won(4, 90_000, 120, { mode: 'daily' }));
    expect(result.records).toEqual({
      classic: { '4x4': { timeMs: 30_000, moves: 40, solved: 1 } },
      daily: { '4x4': { timeMs: 90_000, moves: 120, solved: 1 } },
    });
    expect(result).toMatchObject({ newTime: true, newMoves: true });
  });

  it.each([
    ['an assisted game', won(3, 1000, 2, { assisted: true })],
    ['an unsolved game', createGame(slide(createSolved(3, 3), 'right'), 'classic')],
  ])('does not count %s', (_name, game) => {
    const records: Records = { classic: { '3x3': { timeMs: 30_000, moves: 40, solved: 5 } } };
    const result = recordWin(records, game);
    expect(result.records).toBe(records);
    expect(result).toMatchObject({ counted: false, newTime: false, newMoves: false });
    expect(result.best).toEqual({ timeMs: 30_000, moves: 40, solved: 5 });
  });

  it('does not count a shared puzzle, which anyone can make easy, nor compare it', () => {
    const records: Records = { classic: { '3x3': { timeMs: 30_000, moves: 40, solved: 5 } } };
    const result = recordWin(records, won(3, 1000, 2, { mode: 'shared' }));
    expect(result).toEqual({
      records,
      counted: false,
      best: undefined,
      newTime: false,
      newMoves: false,
    });
  });

  it('does not change the records it gets', () => {
    const records: Records = Object.freeze({
      classic: Object.freeze({ '3x3': Object.freeze({ timeMs: 30_000, moves: 40, solved: 1 }) }),
    });
    expect(() => recordWin(records, won(3, 1000, 2))).not.toThrow();
    expect(records).toEqual({ classic: { '3x3': { timeMs: 30_000, moves: 40, solved: 1 } } });
  });

  test.prop([
    fc.array(fc.tuple(fc.nat({ max: 3_600_000 }), fc.nat({ max: 10_000 })), { minLength: 1 }),
  ])('the best is the minimum of every counted win, and every win is counted', (results) => {
    const records = results.reduce<Records>(
      (current, [timeMs, moves]) => recordWin(current, won(3, timeMs, moves)).records,
      {},
    );
    expect(records.classic?.['3x3']).toEqual({
      timeMs: Math.min(...results.map(([timeMs]) => timeMs)),
      moves: Math.min(...results.map(([, moves]) => moves)),
      solved: results.length,
    });
  });
});

describe('bestMoves', () => {
  it('reads the fewest moves for the game’s mode and size', () => {
    const { records } = recordWin({}, won(4, 9000, 30));
    const classic = createGame(createSolved(4, 4), 'classic');
    expect(bestMoves(records, classic)).toBe(30);
    expect(bestMoves(records, createGame(createSolved(3, 3), 'classic'))).toBeUndefined();
    expect(bestMoves(records, createGame(createSolved(4, 4), 'daily'))).toBeUndefined();
  });

  it('has none for a shared puzzle, which keeps no records', () => {
    const { records } = recordWin({}, won(4, 9000, 30));
    expect(bestMoves(records, createGame(createSolved(4, 4), 'shared'))).toBeUndefined();
  });
});

describe('recordsToSave and recordsFromSave', () => {
  it('survive a trip through storage', () => {
    const records: Records = {
      classic: {
        '3x3': { timeMs: 30_000, moves: 40, solved: 3 },
        '8x8': { timeMs: 3_600_000.5, moves: 9000, solved: 1 },
      },
      daily: { '4x4': { timeMs: 60_000, moves: 70, solved: 12 } },
    };
    expect(recordsFromSave(throughStorage(recordsToSave(records)))).toEqual(records);
  });

  it('read empty records', () => {
    expect(recordsFromSave({ version: 2, records: {} })).toEqual({});
    expect(recordsFromSave({ version: 2, records: { classic: {} } })).toEqual({ classic: {} });
  });

  // Version 1 kept bests by size, for classic games only, and did not count games: each best
  // means at least one win.
  it('read version 1 as classic records with one game each', () => {
    const v1 = { version: 1, bests: { '4x4': { timeMs: 90_000, moves: 120 } } };
    expect(recordsFromSave(v1)).toEqual({
      classic: { '4x4': { timeMs: 90_000, moves: 120, solved: 1 } },
    });
  });

  const v2 = (stats: unknown): unknown => ({ version: 2, records: { classic: { '3x3': stats } } });
  it.each([
    ['null', null],
    ['a string', 'records'],
    ['another version', { version: 3, records: {} }],
    ['records as a list', { version: 2, records: [] }],
    ['an unknown mode', { version: 2, records: { shared: {} } }],
    ['a mode that is a list', { version: 2, records: { classic: [] } }],
    ['an unknown size', { version: 2, records: { classic: { '9x9': {} } } }],
    ['a size that is not a size', { version: 2, records: { daily: { big: {} } } }],
    ['a negative time', v2({ timeMs: -1, moves: 1, solved: 1 })],
    ['a time that JSON turned into null', v2({ timeMs: null, moves: 1, solved: 1 })],
    ['a fractional move count', v2({ timeMs: 1, moves: 1.5, solved: 1 })],
    ['no games solved', v2({ timeMs: 1, moves: 1, solved: 0 })],
    ['stats that are null', v2(null)],
    ['a missing field', v2({ timeMs: 1, moves: 1 })],
    ['version 1 with a bad best', { version: 1, bests: { '3x3': { timeMs: 1 } } }],
    ['version 1 with bests as a list', { version: 1, bests: [] }],
  ])('refuse %s', (_name, value) => {
    expect(recordsFromSave(value)).toBeUndefined();
  });

  test.prop([fc.jsonValue()])('never throw on any JSON', (value) => {
    expect(() => recordsFromSave(value)).not.toThrow();
  });
});
