import type { PuzzleState, Tile } from '../core/index';
import { move } from '../core/index';

interface ReplayEffects {
  /** Draws a board; resolves when its tiles have landed. */
  readonly show: (board: PuzzleState) => Promise<void>;
  /** The pause between moves, so the eye can follow them. */
  readonly wait: () => Promise<void>;
}

interface Replay {
  /** Stops before the next board; the caller draws whatever comes next. */
  readonly stop: () => void;
  /** True when every move was shown, false when stopped first. */
  readonly finished: Promise<boolean>;
}

/**
 * Plays a solution back on the board: the starting board, then the board after each move. It
 * changes no game state, so nothing is counted and nothing is saved; the game stays solved.
 */
export function replay(start: PuzzleState, moves: readonly Tile[], effects: ReplayEffects): Replay {
  let stopped = false;
  const play = async (): Promise<boolean> => {
    let board = start;
    await effects.show(board);
    for (const tile of moves) {
      await effects.wait();
      // Read through a function: the flag changes while this loop waits.
      if (isStopped()) return false;
      board = move(board, tile);
      await effects.show(board);
    }
    return true;
  };
  const isStopped = (): boolean => stopped;
  return {
    stop() {
      stopped = true;
    },
    finished: play(),
  };
}
