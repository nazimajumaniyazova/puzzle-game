import { beforeEach, describe, expect, it } from 'vitest';

import type { GameAction, GameState } from '../core/index';
import { createGame, createSolved, gameReducer, slide } from '../core/index';
import type { ClockEnv } from './clock';
import { startClock } from './clock';
import type { Store } from './store';
import { createStore } from './store';

/** A clock, frames and page visibility that the test moves by hand. */
class FakeEnv implements ClockEnv {
  time = 0;
  hidden = false;
  private frame: (() => void) | undefined;
  private visibility: (() => void) | undefined;

  now = (): number => this.time;
  requestFrame = (callback: () => void): number => {
    this.frame = callback;
    return 1;
  };
  cancelFrame = (): void => {
    this.frame = undefined;
  };
  isHidden = (): boolean => this.hidden;
  onVisibilityChange = (listener: () => void): (() => void) => {
    this.visibility = listener;
    return () => (this.visibility = undefined);
  };

  get frameRequested(): boolean {
    return this.frame !== undefined;
  }

  /** Moves time forward and runs the pending frame, as the browser would. */
  advance(ms: number): void {
    this.time += ms;
    const frame = this.frame;
    this.frame = undefined;
    frame?.();
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.visibility?.();
  }
}

// The blank is in the bottom-left corner with tile 7 to its right; sliding left starts the clock.
const BOARD = slide(slide(createSolved(3), 'right'), 'right');

let env: FakeEnv;
let store: Store<GameState, GameAction>;
let ticks: number[];

beforeEach(() => {
  env = new FakeEnv();
  store = createStore(gameReducer, createGame(BOARD, 'classic'));
  ticks = [];
  startClock(store, (ms) => ticks.push(ms), env);
});

const play = (): void => {
  store.dispatch({ type: 'slide', direction: 'left', now: env.time });
};

describe('startClock', () => {
  it('shows the current time at once and does not run before the first move', () => {
    expect(env.frameRequested).toBe(false);
    expect(ticks).toEqual([0]);
  });

  // Old issue 10: the 2022 timer counted setInterval ticks, which drift. Time now comes from the
  // clock, so irregular frames still give the exact elapsed time.
  it('reports time read from the clock, not counted from frames', () => {
    play();
    env.advance(700);
    env.advance(950);
    env.advance(1);
    env.advance(1349);
    expect(ticks).toEqual([0, 1650, 3000]);
  });

  it('reports only when the whole second changes, to keep screen updates rare', () => {
    play();
    for (let frame = 0; frame < 120; frame += 1) env.advance(16);
    expect(ticks).toEqual([0, 1008]);
  });

  // Old issue 10: the 2022 timer kept running in a background tab.
  it('pauses the game while the page is hidden and resumes when it is back', () => {
    play();
    env.advance(2000);
    env.setHidden(true);
    expect(store.getState().status).toBe('paused');
    expect(env.frameRequested).toBe(false);
    env.time += 60_000;
    env.setHidden(false);
    expect(store.getState().status).toBe('playing');
    env.advance(1000);
    expect(ticks.at(-1)).toBe(3000);
  });

  it('keeps a game the player paused paused when the page comes back', () => {
    play();
    store.dispatch({ type: 'pause', now: env.time });
    env.setHidden(true);
    env.setHidden(false);
    expect(store.getState().status).toBe('paused');
  });

  it('does not resume if the game changed while the page was hidden', () => {
    play();
    env.setHidden(true);
    store.dispatch({ type: 'newGame', board: BOARD, mode: 'classic', now: env.time });
    env.setHidden(false);
    expect(store.getState().status).toBe('ready');
  });

  it('stops and reports the final time when the game is won', () => {
    store = createStore(gameReducer, createGame(slide(createSolved(3), 'right'), 'classic'));
    ticks = [];
    startClock(store, (ms) => ticks.push(ms), env);
    store.dispatch({ type: 'slide', direction: 'left', now: 500 });
    expect(store.getState().status).toBe('solved');
    expect(env.frameRequested).toBe(false);
    expect(ticks).toEqual([0]);
  });

  it('can be stopped', () => {
    env = new FakeEnv();
    store = createStore(gameReducer, createGame(BOARD, 'classic'));
    const stop = startClock(store, () => undefined, env);
    play();
    stop();
    expect(env.frameRequested).toBe(false);
    env.setHidden(true);
    expect(store.getState().status).toBe('playing');
  });
});
