import type { GameAction, GameState } from '../core/index';
import { elapsedMs } from '../core/index';
import type { Store } from './store';

/** What the clock needs from the browser; tests pass a fake that they move by hand. */
export interface ClockEnv {
  now(): number;
  requestFrame(callback: () => void): number;
  cancelFrame(id: number): void;
  isHidden(): boolean;
  /** Returns a function that removes the listener. */
  onVisibilityChange(listener: () => void): () => void;
}

// performance.now() is monotonic, so changing the system clock mid-game does not change the time.
// It restarts on reload, which is safe: a saved game comes back ready, with no clock running.
const browserEnv = (): ClockEnv => ({
  now: () => performance.now(),
  requestFrame: (callback) => requestAnimationFrame(callback),
  cancelFrame: (id) => {
    cancelAnimationFrame(id);
  },
  isHidden: () => document.visibilityState === 'hidden',
  onVisibilityChange(listener) {
    document.addEventListener('visibilitychange', listener);
    return () => {
      document.removeEventListener('visibilitychange', listener);
    };
  },
});

/**
 * Shows the play time and pauses the game while the page is hidden.
 *
 * The 2022 timer counted `setInterval` ticks, which drift, and kept running in a background tab
 * (old issue 10). Here the time is always `elapsedMs(state, now)`, read once per frame while the
 * game is playing; `onTick` is called only when the whole second changes. When the page is hidden
 * the clock pauses the game, and resumes it when the page is back, unless the player paused it or
 * the game changed meanwhile. Returns a function that stops the clock.
 */
export function startClock(
  store: Store<GameState, GameAction>,
  onTick: (ms: number) => void,
  env: ClockEnv = browserEnv(),
): () => void {
  let frame: number | undefined;
  let shownSecond: number | undefined;
  // The state right after the clock paused the game; resume only if nothing changed it since.
  let pausedByClock: GameState | undefined;

  const report = (): void => {
    const ms = elapsedMs(store.getState(), env.now());
    const second = Math.floor(ms / 1000);
    if (second === shownSecond) return;
    shownSecond = second;
    onTick(ms);
  };

  const onFrame = (): void => {
    report();
    frame = env.requestFrame(onFrame);
  };

  const stopFrames = (): void => {
    if (frame === undefined) return;
    env.cancelFrame(frame);
    frame = undefined;
  };

  const sync = (): void => {
    report();
    if (store.getState().status === 'playing') frame ??= env.requestFrame(onFrame);
    else stopFrames();
  };

  const onVisibility = (): void => {
    const now = env.now();
    if (env.isHidden()) {
      if (store.getState().status !== 'playing') return;
      store.dispatch({ type: 'pause', now });
      pausedByClock = store.getState();
    } else if (pausedByClock !== undefined) {
      if (store.getState() === pausedByClock) store.dispatch({ type: 'resume', now });
      pausedByClock = undefined;
    }
  };

  const unsubscribe = store.subscribe(sync);
  const stopListening = env.onVisibilityChange(onVisibility);
  sync();

  return () => {
    unsubscribe();
    stopListening();
    stopFrames();
  };
}
