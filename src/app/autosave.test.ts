import { describe, expect, it, vi } from 'vitest';

import { createGame, createSolved, gameReducer, slide, toSave } from '../core/index';
import type { SaveStorage } from './autosave';
import { restoreGame, SAVE_KEY, startAutosave } from './autosave';
import { createStore } from './store';

/** In-memory storage; `broken` makes every call throw, like a full or blocked localStorage. */
class FakeStorage implements SaveStorage {
  readonly items = new Map<string, string>();
  broken = false;

  getItem(key: string): string | null {
    if (this.broken) throw new Error('SecurityError');
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.broken) throw new Error('QuotaExceededError');
    this.items.set(key, value);
  }
}

const BOARD = slide(slide(createSolved(3), 'right'), 'right');

describe('restoreGame', () => {
  it('restores the saved game', () => {
    const storage = new FakeStorage();
    const game = createGame(BOARD, 'classic');
    storage.setItem(SAVE_KEY, JSON.stringify(toSave(game, 0)));
    expect(restoreGame(storage)).toEqual({ ok: true, state: game });
  });

  it.each([
    ['nothing saved', 'empty', (): FakeStorage => new FakeStorage()],
    [
      'text that is not JSON',
      'corrupted',
      (): FakeStorage => {
        const storage = new FakeStorage();
        storage.setItem(SAVE_KEY, '{"version":');
        return storage;
      },
    ],
    [
      'JSON that is not a game',
      'corrupted',
      (): FakeStorage => {
        const storage = new FakeStorage();
        storage.setItem(SAVE_KEY, '{"version":1}');
        return storage;
      },
    ],
    [
      'storage that throws',
      'unavailable',
      (): FakeStorage => {
        const storage = new FakeStorage();
        storage.broken = true;
        return storage;
      },
    ],
  ])('reports %s instead of throwing', (_, reason, makeStorage) => {
    expect(restoreGame(makeStorage())).toEqual({ ok: false, reason });
  });

  it('reports storage that the browser does not give at all', () => {
    expect(restoreGame(null)).toEqual({ ok: false, reason: 'unavailable' });
  });
});

describe('startAutosave', () => {
  const setup = (storage: SaveStorage | null) => {
    const store = createStore(gameReducer, createGame(BOARD, 'classic'));
    const onFailure = vi.fn();
    let time = 0;
    const stop = startAutosave(store, onFailure, { now: () => time, storage });
    const later = (ms: number): void => {
      time += ms;
    };
    return { store, onFailure, stop, later };
  };

  it('saves after every change, so a reload restores the game where it was', () => {
    const storage = new FakeStorage();
    const { store } = setup(storage);
    store.dispatch({ type: 'slide', direction: 'left', now: 0 });
    const restored = restoreGame(storage);
    expect(restored.ok && restored.state.board).toEqual(store.getState().board);
    expect(restored.ok && restored.state.status).toBe('paused');
  });

  // A running game is saved as paused at the moment of saving. The clock also pauses the game when
  // the page is hidden, which is the last moment a closing page reliably gets to save.
  it('saves the play time up to the moment of saving', () => {
    const storage = new FakeStorage();
    const { store, later } = setup(storage);
    store.dispatch({ type: 'slide', direction: 'left', now: 0 });
    later(4000);
    store.dispatch({ type: 'slide', direction: 'right', now: 4000 });
    const restored = restoreGame(storage);
    expect(restored.ok && restored.state.accumulatedMs).toBe(4000);
  });

  it('does not save when nothing changed', () => {
    const storage = new FakeStorage();
    const { store } = setup(storage);
    store.dispatch({ type: 'undo', now: 0 });
    expect(storage.items.size).toBe(0);
  });

  it('reports a failed save once and keeps the game going', () => {
    const storage = new FakeStorage();
    storage.broken = true;
    const { store, onFailure } = setup(storage);
    store.dispatch({ type: 'slide', direction: 'left', now: 0 });
    store.dispatch({ type: 'slide', direction: 'right', now: 100 });
    expect(onFailure).toHaveBeenCalledOnce();
    expect(store.getState().moves).toBe(2);
  });

  it('reports missing storage on the first save', () => {
    const { store, onFailure } = setup(null);
    expect(onFailure).not.toHaveBeenCalled();
    store.dispatch({ type: 'slide', direction: 'left', now: 0 });
    expect(onFailure).toHaveBeenCalledOnce();
  });

  it('stops saving when stopped', () => {
    const storage = new FakeStorage();
    const { store, stop } = setup(storage);
    stop();
    store.dispatch({ type: 'slide', direction: 'left', now: 0 });
    expect(storage.items.size).toBe(0);
  });
});
