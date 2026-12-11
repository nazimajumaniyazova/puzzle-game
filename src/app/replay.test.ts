import { describe, expect, it } from 'vitest';

import type { PuzzleState } from '../core/index';
import { createSolved, slide } from '../core/index';
import { playMoves, replay } from './replay';

// 3×3 with the blank moved two cells left: 7 and 8 to go.
const START = slide(slide(createSolved(3), 'right'), 'right');

const setup = () => {
  const shown: string[] = [];
  const show = (board: PuzzleState): Promise<void> => {
    shown.push(board.tiles.join(''));
    return Promise.resolve();
  };
  return { shown, show };
};

describe('replay', () => {
  it('shows the starting board, then the board after each move, and ends solved', async () => {
    const { shown, show } = setup();
    const playing = replay(START, [7, 8], { show, wait: () => Promise.resolve() });
    await expect(playing.finished).resolves.toBe(true);
    expect(shown).toEqual(['123456078', '123456708', '123456780']);
  });

  it('shows nothing more once stopped', async () => {
    const { shown, show } = setup();
    let stop = (): void => undefined;
    const wait = (): Promise<void> => {
      if (shown.length === 2) stop();
      return Promise.resolve();
    };
    const playing = replay(START, [7, 8], { show, wait });
    stop = playing.stop;
    await expect(playing.finished).resolves.toBe(false);
    expect(shown).toHaveLength(2);
  });
});

describe('playMoves', () => {
  const noPause = (): Promise<void> => Promise.resolve();

  it('makes every move after a pause and reports that it finished', async () => {
    const log: string[] = [];
    const wait = (): Promise<void> => {
      log.push('wait');
      return Promise.resolve();
    };
    const step = (tile: number): boolean => {
      log.push(String(tile));
      return true;
    };
    await expect(playMoves([7, 8], { step, wait }).finished).resolves.toBe(true);
    expect(log).toEqual(['wait', '7', 'wait', '8']);
  });

  it('ends when a move no longer applies', async () => {
    const made: number[] = [];
    const step = (tile: number): boolean => {
      made.push(tile);
      return made.length < 2;
    };
    await expect(playMoves([7, 8, 9], { step, wait: noPause }).finished).resolves.toBe(false);
    expect(made).toEqual([7, 8]);
  });

  it('makes no move once stopped', async () => {
    const made: number[] = [];
    const playing = playMoves([7, 8], {
      step: (tile) => made.push(tile) > 0,
      wait: noPause,
    });
    playing.stop();
    await expect(playing.finished).resolves.toBe(false);
    expect(made).toEqual([]);
  });
});
