import { fc, test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import type { GameMode, GameState, Records } from './index';
import {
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
  it('keeps the first win as the best and marks both as new', () => {
    const result = recordWin({}, won(4, 90_000, 120));
    expect(result).toEqual({
      records: { '4x4': { timeMs: 90_000, moves: 120 } },
      counted: true,
      best: { timeMs: 90_000, moves: 120 },
      newTime: true,
      newMoves: true,
    });
  });

  it('keeps the best time and the fewest moves apart', () => {
    const first = recordWin({}, won(4, 90_000, 120)).records;
    const result = recordWin(first, won(4, 60_000, 150));
    expect(result.best).toEqual({ timeMs: 60_000, moves: 120 });
    expect(result.newTime).toBe(true);
    expect(result.newMoves).toBe(false);
  });

  it('does not call an equal result a new best', () => {
    const first = recordWin({}, won(3, 30_000, 40)).records;
    const result = recordWin(first, won(3, 30_000, 40));
    expect(result.newTime).toBe(false);
    expect(result.newMoves).toBe(false);
  });

  it('keeps each board size on its own', () => {
    const three = recordWin({}, won(3, 30_000, 40)).records;
    const result = recordWin(three, won(4, 90_000, 120));
    expect(result.records).toEqual({
      '3x3': { timeMs: 30_000, moves: 40 },
      '4x4': { timeMs: 90_000, moves: 120 },
    });
    expect(result.newTime).toBe(true);
  });

  it.each([
    ['an assisted game', won(3, 1000, 2, { assisted: true })],
    ['a shared puzzle, which anyone can make easy', won(3, 1000, 2, { mode: 'shared' })],
    ['an unsolved game', createGame(slide(createSolved(3, 3), 'right'), 'classic')],
  ])('does not count %s', (_name, game) => {
    const records: Records = { '3x3': { timeMs: 30_000, moves: 40 } };
    const result = recordWin(records, game);
    expect(result.records).toBe(records);
    expect(result).toMatchObject({ counted: false, newTime: false, newMoves: false });
    expect(result.best).toEqual({ timeMs: 30_000, moves: 40 });
  });

  it('does not change the records it gets', () => {
    const records: Records = Object.freeze({ '3x3': Object.freeze({ timeMs: 30_000, moves: 40 }) });
    expect(() => recordWin(records, won(3, 1000, 2))).not.toThrow();
    expect(records).toEqual({ '3x3': { timeMs: 30_000, moves: 40 } });
  });

  test.prop([
    fc.array(fc.tuple(fc.nat({ max: 3_600_000 }), fc.nat({ max: 10_000 })), { minLength: 1 }),
  ])('the best is the minimum of every counted win', (results) => {
    const records = results.reduce<Records>(
      (current, [timeMs, moves]) => recordWin(current, won(3, timeMs, moves)).records,
      {},
    );
    expect(records['3x3']).toEqual({
      timeMs: Math.min(...results.map(([timeMs]) => timeMs)),
      moves: Math.min(...results.map(([, moves]) => moves)),
    });
  });
});

describe('recordsToSave and recordsFromSave', () => {
  it('survive a trip through storage', () => {
    const records: Records = {
      '3x3': { timeMs: 30_000, moves: 40 },
      '8x8': { timeMs: 3_600_000.5, moves: 9000 },
    };
    expect(recordsFromSave(throughStorage(recordsToSave(records)))).toEqual(records);
  });

  it('read empty records', () => {
    expect(recordsFromSave({ version: 1, bests: {} })).toEqual({});
  });

  it.each([
    ['null', null],
    ['a string', 'records'],
    ['another version', { version: 2, bests: {} }],
    ['bests as a list', { version: 1, bests: [] }],
    ['an unknown size', { version: 1, bests: { '9x9': { timeMs: 1, moves: 1 } } }],
    ['a size that is not a size', { version: 1, bests: { big: { timeMs: 1, moves: 1 } } }],
    ['a negative time', { version: 1, bests: { '3x3': { timeMs: -1, moves: 1 } } }],
    [
      'a time that JSON turned into null',
      { version: 1, bests: { '3x3': { timeMs: null, moves: 1 } } },
    ],
    ['a fractional move count', { version: 1, bests: { '3x3': { timeMs: 1, moves: 1.5 } } }],
    ['a best that is null', { version: 1, bests: { '3x3': null } }],
    ['a missing field', { version: 1, bests: { '3x3': { timeMs: 1 } } }],
  ])('refuse %s', (_name, value) => {
    expect(recordsFromSave(value)).toBeUndefined();
  });

  test.prop([fc.jsonValue()])('never throw on any JSON', (value) => {
    expect(() => recordsFromSave(value)).not.toThrow();
  });
});
