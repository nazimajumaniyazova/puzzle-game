import { fc, test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import { direction } from '../../test/arbitraries';
import type { GameAction, GameState, PuzzleState } from './index';
import {
  createGame,
  createRng,
  createShuffled,
  createSolved,
  elapsedMs,
  gameReducer,
  slide,
} from './index';

/** Solved 3×3 with the blank moved two cells left: one click on tile 8 shifts 7 and 8 back. */
const TWO_FROM_SOLVED: PuzzleState = slide(slide(createSolved(3), 'right'), 'right');

const run = (state: GameState, actions: readonly GameAction[]): GameState =>
  actions.reduce(gameReducer, state);

describe('createGame', () => {
  it('starts ready, with nothing counted yet', () => {
    expect(createGame(TWO_FROM_SOLVED, 'classic')).toEqual({
      status: 'ready',
      mode: 'classic',
      start: TWO_FROM_SOLVED,
      board: TWO_FROM_SOLVED,
      past: [],
      future: [],
      moves: 0,
      accumulatedMs: 0,
      hints: 0,
      assisted: false,
    });
  });
});

describe('moves', () => {
  const game = createGame(TWO_FROM_SOLVED, 'classic');

  it('starts the clock on the first move that changes the board', () => {
    const next = gameReducer(game, { type: 'slide', direction: 'left', now: 1000 });
    expect(next).toMatchObject({ status: 'playing', resumedAt: 1000, moves: 1 });
    expect(elapsedMs(next, 4000)).toBe(3000);
  });

  it('ignores a move that changes nothing, returning the same object', () => {
    expect(gameReducer(game, { type: 'move', tile: 2, now: 1000 })).toBe(game);
  });

  // Old problem 4: the 2022 game checked for a win in a setTimeout four seconds after each move.
  it('counts every tile of a row shift and ends the game on the move that solves it', () => {
    const next = run(game, [
      { type: 'slide', direction: 'left', now: 1000 },
      { type: 'slide', direction: 'right', now: 2000 },
      { type: 'move', tile: 8, now: 5000 },
    ]);
    expect(next).toMatchObject({ status: 'solved', moves: 4, accumulatedMs: 4000 });
    expect(next.board).toEqual(createSolved(3));
    expect(elapsedMs(next, 99_000)).toBe(4000);
  });

  it('ends at once with zero time when the first move solves the board', () => {
    const next = gameReducer(game, { type: 'move', tile: 8, now: 1000 });
    expect(next).toMatchObject({ status: 'solved', moves: 2, accumulatedMs: 0 });
  });

  it('ignores everything but a new game once solved', () => {
    const solved = gameReducer(game, { type: 'move', tile: 8, now: 1000 });
    for (const action of [
      { type: 'slide', direction: 'up', now: 2000 },
      { type: 'undo', now: 2000 },
      { type: 'pause', now: 2000 },
      { type: 'resume', now: 2000 },
    ] as const) {
      expect(gameReducer(solved, action)).toBe(solved);
    }
  });
});

describe('undo and redo', () => {
  const playing = gameReducer(createGame(TWO_FROM_SOLVED, 'classic'), {
    type: 'slide',
    direction: 'left',
    now: 1000,
  });

  it('count as moves, because the tiles really move', () => {
    const undone = gameReducer(playing, { type: 'undo', now: 2000 });
    expect(undone).toMatchObject({ status: 'playing', moves: 2, board: TWO_FROM_SOLVED });
    expect(gameReducer(undone, { type: 'redo', now: 3000 })).toMatchObject({
      moves: 3,
      board: playing.board,
    });
  });

  it('do nothing when there is nothing to undo or redo', () => {
    expect(gameReducer(playing, { type: 'redo', now: 2000 })).toBe(playing);
    const undone = gameReducer(playing, { type: 'undo', now: 2000 });
    expect(gameReducer(undone, { type: 'undo', now: 3000 })).toBe(undone);
  });

  it('forget the undone moves after a new move', () => {
    const branched = run(playing, [
      { type: 'undo', now: 2000 },
      { type: 'slide', direction: 'down', now: 3000 },
    ]);
    expect(branched.future).toEqual([]);
    expect(gameReducer(branched, { type: 'redo', now: 4000 })).toBe(branched);
  });
});

describe('pause and resume', () => {
  const playing = gameReducer(createGame(TWO_FROM_SOLVED, 'classic'), {
    type: 'slide',
    direction: 'left',
    now: 1000,
  });

  it('stop and restart the clock', () => {
    const paused = gameReducer(playing, { type: 'pause', now: 5000 });
    expect(paused).toMatchObject({ status: 'paused', accumulatedMs: 4000 });
    expect(paused).not.toHaveProperty('resumedAt');
    expect(elapsedMs(paused, 60_000)).toBe(4000);
    const resumed = gameReducer(paused, { type: 'resume', now: 10_000 });
    expect(elapsedMs(resumed, 12_000)).toBe(6000);
  });

  it('block moves, undo and redo while paused', () => {
    const paused = gameReducer(playing, { type: 'pause', now: 5000 });
    expect(gameReducer(paused, { type: 'slide', direction: 'right', now: 6000 })).toBe(paused);
    expect(gameReducer(paused, { type: 'undo', now: 6000 })).toBe(paused);
  });

  it('ignore a pause before the first move and a resume while playing', () => {
    const ready = createGame(TWO_FROM_SOLVED, 'classic');
    expect(gameReducer(ready, { type: 'pause', now: 1000 })).toBe(ready);
    expect(gameReducer(playing, { type: 'resume', now: 2000 })).toBe(playing);
  });

  it('never report negative time if the clock goes backwards', () => {
    expect(elapsedMs(playing, 500)).toBe(0);
  });
});

describe('hint', () => {
  const ready = createGame(TWO_FROM_SOLVED, 'classic');
  const playing = gameReducer(ready, { type: 'slide', direction: 'left', now: 1000 });

  it('counts the hint and marks the game assisted, before the first move and while playing', () => {
    expect(gameReducer(ready, { type: 'hint' })).toEqual({ ...ready, hints: 1, assisted: true });
    const twice = run(playing, [{ type: 'hint' }, { type: 'hint' }]);
    expect(twice).toEqual({ ...playing, hints: 2, assisted: true });
  });

  it('is ignored while paused and after the win', () => {
    const paused = gameReducer(playing, { type: 'pause', now: 2000 });
    expect(gameReducer(paused, { type: 'hint' })).toBe(paused);
    const solved = gameReducer(ready, { type: 'move', tile: 8, now: 1000 });
    expect(gameReducer(solved, { type: 'hint' })).toBe(solved);
  });

  it('is forgotten by a new game', () => {
    const hinted = gameReducer(playing, { type: 'hint' });
    const fresh = createShuffled(3, 3, createRng('hint'));
    expect(
      gameReducer(hinted, { type: 'newGame', board: fresh, mode: 'classic', now: 2000 }),
    ).toMatchObject({ hints: 0, assisted: false });
  });
});

describe('assist', () => {
  const ready = createGame(TWO_FROM_SOLVED, 'classic');
  const playing = gameReducer(ready, { type: 'slide', direction: 'left', now: 1000 });

  it('marks the game assisted without counting a hint, before the first move and while playing', () => {
    expect(gameReducer(ready, { type: 'assist' })).toEqual({ ...ready, assisted: true });
    expect(gameReducer(playing, { type: 'assist' })).toEqual({ ...playing, assisted: true });
  });

  it('is ignored while paused and after the win', () => {
    const paused = gameReducer(playing, { type: 'pause', now: 2000 });
    expect(gameReducer(paused, { type: 'assist' })).toBe(paused);
    const solved = gameReducer(ready, { type: 'move', tile: 8, now: 1000 });
    expect(gameReducer(solved, { type: 'assist' })).toBe(solved);
  });

  it('is forgotten by a new game', () => {
    const assisted = gameReducer(playing, { type: 'assist' });
    const fresh = createShuffled(3, 3, createRng('assist'));
    expect(
      gameReducer(assisted, { type: 'newGame', board: fresh, mode: 'classic', now: 2000 }),
    ).toMatchObject({ assisted: false });
  });
});

// Old problem 8: the 2022 game copied its new-game logic into three places. Here every new game,
// whatever the mode, is one action that resets everything.
describe('newGame', () => {
  const playing = gameReducer(createGame(TWO_FROM_SOLVED, 'classic'), {
    type: 'slide',
    direction: 'left',
    now: 1000,
  });
  const fresh = createShuffled(4, 4, createRng('fresh'));

  it('replaces the whole game from any status', () => {
    expect(
      gameReducer(playing, { type: 'newGame', board: fresh, mode: 'daily', now: 2000 }),
    ).toEqual(createGame(fresh, 'daily'));
  });

  it.each([
    ['a malformed board', { rows: 2, cols: 2, tiles: [1, 1, 2, 0] }],
    ['an unsolvable board', { rows: 2, cols: 2, tiles: [2, 1, 3, 0] }],
    ['the solved board', createSolved(3)],
  ])('ignores %s', (_, board) => {
    expect(gameReducer(playing, { type: 'newGame', board, mode: 'shared', now: 2000 })).toBe(
      playing,
    );
  });
});

describe('properties', () => {
  const board = fc
    .tuple(fc.integer({ min: 2, max: 4 }), fc.integer({ min: 2, max: 4 }), fc.string())
    .map(([rows, cols, seed]) => createShuffled(rows, cols, createRng(seed)));

  // Old problem 3: in 2022 the board lived in the DOM and the array was not updated after moves.
  // Here the history is the state, so undoing every move must give back the start board exactly.
  test.prop([board, fc.array(direction, { maxLength: 40 })])(
    'undoing every move returns the start board and redo replays the game',
    (start, directions) => {
      let now = 0;
      const played = run(
        createGame(start, 'classic'),
        directions.map((dir) => ({ type: 'slide', direction: dir, now: (now += 1000) })),
      );
      fc.pre(played.status === 'playing');
      const undo = Array.from({ length: played.past.length }, () => ({
        type: 'undo' as const,
        now: (now += 1000),
      }));
      const undone = run(played, undo);
      expect(undone.board).toEqual(start);
      const redone = run(
        undone,
        undo.map(() => ({ type: 'redo' as const, now: (now += 1000) })),
      );
      expect(redone.board).toEqual(played.board);
    },
  );
});
