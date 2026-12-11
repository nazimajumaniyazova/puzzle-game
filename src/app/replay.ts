import type { PuzzleState, Tile } from '../core/index';
import { move } from '../core/index';

interface PlayEffects {
  /** Makes one move; returns false when it no longer applies, which ends the play. */
  readonly step: (tile: Tile) => boolean | Promise<boolean>;
  /** The pause before each move, so the eye can follow them. */
  readonly wait: () => Promise<void>;
}

interface ReplayEffects {
  /** Draws a board; resolves when its tiles have landed. */
  readonly show: (board: PuzzleState) => Promise<void>;
  /** The pause between moves, so the eye can follow them. */
  readonly wait: () => Promise<void>;
}

interface Playback {
  /** Stops before the next move. */
  readonly stop: () => void;
  /** True when every move was made, false when stopped or refused first. */
  readonly finished: Promise<boolean>;
}

/** Makes moves one at a time, each after a pause, until they run out, one is refused or stop(). */
export function playMoves(moves: readonly Tile[], effects: PlayEffects): Playback {
  let stopped = false;
  // Read through a function: the flag changes while the loop waits.
  const isStopped = (): boolean => stopped;
  const play = async (): Promise<boolean> => {
    for (const tile of moves) {
      await effects.wait();
      if (isStopped() || !(await effects.step(tile))) return false;
    }
    return true;
  };
  return {
    stop() {
      stopped = true;
    },
    finished: play(),
  };
}

/**
 * Plays a solution back on the board: the starting board, then the board after each move. It
 * changes no game state, so nothing is counted and nothing is saved; the game stays solved.
 */
export function replay(
  start: PuzzleState,
  moves: readonly Tile[],
  effects: ReplayEffects,
): Playback {
  let board = start;
  const shown = effects.show(start);
  return playMoves(moves, {
    async wait() {
      await shown;
      await effects.wait();
    },
    async step(tile) {
      board = move(board, tile);
      await effects.show(board);
      return true;
    },
  });
}
