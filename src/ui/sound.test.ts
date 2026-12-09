import { describe, expect, it } from 'vitest';

import type { GameAction, GameState } from '../core/index';
import { createGame, createSolved, gameReducer, slide } from '../core/index';
import { isMove } from './sound';

const start = createGame(slide(slide(createSolved(3), 'right'), 'right'), 'classic');
const after = (state: GameState, action: GameAction): GameState => gameReducer(state, action);
const moved = after(start, { type: 'slide', direction: 'left', now: 0 });

describe('isMove', () => {
  it('is true when a tile moved', () => {
    expect(isMove(start, moved)).toBe(true);
  });

  it('is true for undo and redo, which move tiles too', () => {
    const undone = after(moved, { type: 'undo', now: 1 });
    expect(isMove(moved, undone)).toBe(true);
    expect(isMove(undone, after(undone, { type: 'redo', now: 2 }))).toBe(true);
  });

  // Old issue 9: the 2022 game clicked on tiles that could not move and on the blank.
  it('is false when the board did not change', () => {
    expect(isMove(moved, after(moved, { type: 'pause', now: 1 }))).toBe(false);
    expect(isMove(start, start)).toBe(false);
  });

  it('is false for a new game, which replaces the board without moving a tile', () => {
    const board = slide(createSolved(3), 'down');
    expect(isMove(moved, after(moved, { type: 'newGame', board, mode: 'classic', now: 1 }))).toBe(
      false,
    );
  });
});
