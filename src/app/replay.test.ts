import { describe, expect, it } from 'vitest';

import type { PuzzleState } from '../core/index';
import { createSolved, slide } from '../core/index';
import { replay } from './replay';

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
