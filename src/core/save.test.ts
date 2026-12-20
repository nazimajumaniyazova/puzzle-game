import { fc, test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import { direction } from '../../test/arbitraries';
import type { GameAction, GameState } from './index';
import {
  createGame,
  createRng,
  createShuffled,
  createSolved,
  elapsedMs,
  fromSave,
  gameReducer,
  isSolvable,
  isValid,
  slide,
  toSave,
} from './index';

const START = createShuffled(3, 3, createRng('save'));

/** A JSON round trip, as through localStorage. */
const throughStorage = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

/** One random action, waiting for its time. */
const step: fc.Arbitrary<(now: number) => GameAction> = fc.oneof(
  direction.map((dir) => (now: number): GameAction => ({ type: 'slide', direction: dir, now })),
  fc
    .constantFrom('undo', 'redo', 'pause', 'resume')
    .map((type) => (now: number): GameAction => ({ type, now })),
);

/** Games in every status: random actions on small boards, so some games are won. */
const playedGame: fc.Arbitrary<GameState> = fc
  .tuple(fc.integer({ min: 2, max: 3 }), fc.string(), fc.array(step, { maxLength: 30 }))
  .map(([size, seed, steps]) =>
    steps.reduce(
      (state, action, i) => gameReducer(state, action((i + 1) * 1000)),
      createGame(createShuffled(size, size, createRng(seed)), 'classic'),
    ),
  );

describe('toSave', () => {
  it('stores boards as text and a running game as paused', () => {
    const playing = gameReducer(createGame(START, 'daily'), {
      type: 'slide',
      direction: 'down',
      now: 1000,
    });
    const save = toSave(playing, 4000);
    expect(save).toMatchObject({ version: 1, mode: 'daily', status: 'paused', moves: 1 });
    expect(save.accumulatedMs).toBe(3000);
    expect(typeof save.board).toBe('string');
  });
});

describe('fromSave', () => {
  const save = toSave(createGame(START, 'classic'), 0);

  it('restores a saved game', () => {
    expect(fromSave(throughStorage(save))).toEqual({
      ok: true,
      state: createGame(START, 'classic'),
    });
  });

  // Opening the page again must not show a faded board that waits for Resume (#153).
  it('brings a paused game back ready: the clock starts with the next move, undo or redo', () => {
    const played = [
      { type: 'slide', direction: 'down', now: 1000 },
      { type: 'slide', direction: 'right', now: 2000 },
      { type: 'undo', now: 3000 },
    ] as const satisfies readonly GameAction[];
    const playing = played.reduce<GameState>(gameReducer, createGame(START, 'classic'));
    const restored = fromSave(throughStorage(toSave(playing, 4000)));
    if (!restored.ok) throw new Error('the save did not load');
    const { state } = restored;
    expect(state).toMatchObject({ status: 'ready', moves: 3, accumulatedMs: 3000 });

    for (const action of [
      { type: 'slide', direction: 'up', now: 60_000 },
      { type: 'undo', now: 60_000 },
      { type: 'redo', now: 60_000 },
    ] as const satisfies readonly GameAction[]) {
      const next = gameReducer(state, action);
      expect(next.status).toBe('playing');
      expect(elapsedMs(next, 61_000)).toBe(4000);
    }
  });

  it('restores a won game, which ends on the solved board', () => {
    const oneMoveLeft = slide(createSolved(3), 'right');
    const won = gameReducer(createGame(oneMoveLeft, 'classic'), {
      type: 'slide',
      direction: 'left',
      now: 1000,
    });
    expect(won.status).toBe('solved');
    expect(fromSave(throughStorage(toSave(won, 5000)))).toEqual({ ok: true, state: won });
  });

  it.each([
    ['nothing', undefined],
    ['a string', 'game'],
    ['an array', []],
    ['an unknown version', { ...save, version: 2 }],
    ['an unknown mode', { ...save, mode: 'arcade' }],
    ['a playing status', { ...save, status: 'playing' }],
    ['a broken board', { ...save, board: '3x3.AAAAAAAAA' }],
    ['a board of another size', { ...save, board: '2x2.BCAD' }],
    ['history that is not a list', { ...save, past: '3x3.BCDEFGHAI' }],
    ['history with a broken board', { ...save, future: ['nope'] }],
    ['a move count that is text', { ...save, moves: '3' }],
    ['a negative hint count', { ...save, hints: -1 }],
    ['time that is text', { ...save, accumulatedMs: '0' }],
    ['negative time', { ...save, accumulatedMs: -5 }],
    ['a negative move count', { ...save, moves: -1 }],
    ['a fractional move count', { ...save, moves: 1.5 }],
    ['infinite time', { ...save, accumulatedMs: Number.POSITIVE_INFINITY }],
    ['a non-boolean flag', { ...save, assisted: 'no' }],
    ['a solved status with an unsolved board', { ...save, status: 'solved' }],
  ])('rejects %s', (_, value) => {
    expect(fromSave(value)).toEqual({ ok: false });
  });
});

describe('properties', () => {
  // Property 9: whatever is in storage, loading returns a result and never throws. A rejected save
  // means a new game.
  test.prop([fc.jsonValue()])('any JSON loads or is rejected, never throws', (value) => {
    const result = fromSave(value);
    if (result.ok) expect(isValid(result.state.board)).toBe(true);
  });

  test.prop([playedGame, fc.nat({ max: 100_000 })])(
    'a saved game comes back as it was, but ready if it was running or paused',
    (state, now) => {
      const stopped = gameReducer(state, { type: 'pause', now: 31_000 + now });
      const expected = stopped.status === 'paused' ? { ...stopped, status: 'ready' } : stopped;
      expect(fromSave(throughStorage(toSave(state, 31_000 + now)))).toEqual({
        ok: true,
        state: expected,
      });
    },
  );

  // Corrupting one field of a real save must never crash loading, and whatever loads is playable.
  test.prop([
    playedGame,
    fc.constantFrom('start', 'board', 'past', 'future', 'moves'),
    fc.jsonValue(),
  ])('a save with one corrupted field still loads safely', (state, field, junk) => {
    const save = { ...toSave(state, 50_000), [field]: junk };
    const result = fromSave(save);
    if (result.ok) {
      expect(isValid(result.state.board) && isSolvable(result.state.board)).toBe(true);
    }
  });
});
