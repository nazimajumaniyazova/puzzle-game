import { describe, expect, it } from 'vitest';

import type { GameAction, GameState } from '../core/index';
import { createGame, createSolved, gameReducer, slide } from '../core/index';
import { announce, describeHint } from './announce';

// 3×3, two moves from solved: the last row is 7, 8 and the blank shifted twice to the right.
const start = createGame(slide(slide(createSolved(3), 'right'), 'right'), 'classic');
const after = (state: GameState, action: GameAction): GameState => gameReducer(state, action);
const left = (state: GameState): GameState =>
  after(state, { type: 'slide', direction: 'left', now: 0 });

describe('announce', () => {
  it('says which tile moved, where to, and the move count', () => {
    expect(announce(start, left(start))).toBe('7 moved left. 1 move.');
  });

  it('names every tile of a row shift', () => {
    const shifted = after(start, { type: 'move', tile: 8, now: 0 });
    expect(announce(start, shifted)).toBe('7 and 8 moved left. 2 moves. Solved!');
    // 4×4 with the last row 13, blank, 14, 15.
    const four = createGame(slide(slide(createSolved(4), 'right'), 'right'), 'classic');
    const blankFirst = after(four, { type: 'move', tile: 13, now: 0 });
    expect(announce(four, blankFirst)).toBe('13 moved right. 1 move.');
    expect(announce(blankFirst, after(blankFirst, { type: 'move', tile: 15, now: 1 }))).toBe(
      '13, 14 and 15 moved left. 4 moves. Solved!',
    );
  });

  it('says up and down for moves in a column', () => {
    const up = createGame(slide(createSolved(3), 'down'), 'classic');
    expect(announce(up, after(up, { type: 'slide', direction: 'up', now: 0 }))).toBe(
      '6 moved up. 1 move. Solved!',
    );
  });

  it('says when a move solves the puzzle', () => {
    const one = left(start);
    expect(announce(one, left(one))).toBe('8 moved left. 2 moves. Solved!');
  });

  // Undo and redo count as moves, so the count goes up for them too.
  it('tells undo and redo apart from a move', () => {
    const one = left(start);
    const undone = after(one, { type: 'undo', now: 1 });
    expect(announce(one, undone)).toBe('Undo: 7 moved right. 2 moves.');
    expect(announce(undone, after(undone, { type: 'redo', now: 2 }))).toBe(
      'Redo: 7 moved left. 3 moves.',
    );
  });

  it('announces a new game with its size', () => {
    const board = slide(createSolved(4), 'down');
    expect(announce(start, after(start, { type: 'newGame', board, mode: 'classic', now: 1 }))).toBe(
      'New 4 by 4 game.',
    );
  });

  it('names the day of a daily puzzle', () => {
    const board = slide(createSolved(4), 'down');
    const daily = after(start, {
      type: 'newGame',
      board,
      mode: 'daily',
      day: '2026-12-01',
      now: 1,
    });
    expect(announce(start, daily)).toBe('Daily puzzle of 2026-12-01, 4 by 4.');
  });

  it('announces pause and resume', () => {
    const playing = left(start);
    const paused = after(playing, { type: 'pause', now: 1 });
    expect(announce(playing, paused)).toBe('Paused.');
    expect(announce(paused, after(paused, { type: 'resume', now: 2 }))).toBe('Resumed.');
  });

  it('says nothing when nothing changed', () => {
    expect(announce(start, start)).toBeNull();
    // A click on a tile that cannot move (5 shares no row or column with the blank) changes nothing.
    expect(announce(start, after(start, { type: 'move', tile: 5, now: 0 }))).toBeNull();
  });
});

describe('describeHint', () => {
  it('names the tile and says whether the move is optimal', () => {
    expect(describeHint({ tile: 7, optimal: true })).toBe('Hint: move 7, an optimal move.');
    expect(describeHint({ tile: 12, optimal: false })).toBe('Hint: move 12, a strategy move.');
  });
});
