import type { GameAction, GameState } from '../core/index';
import { fromSave, toSave } from '../core/index';
import type { Store } from './store';

/** The part of `localStorage` that autosave uses; tests pass an in-memory fake. */
export type SaveStorage = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * The format version is in the key as well as in the data. When the format changes, the new code
 * reads the old key, converts it, writes the new key and removes the old one. Until then there is
 * nothing to migrate, so no migration code exists yet.
 */
export const SAVE_KEY = 'puzzle-game:save:v1';

export type RestoreResult =
  | { readonly ok: true; readonly state: GameState }
  | { readonly ok: false; readonly reason: 'unavailable' | 'empty' | 'corrupted' };

// Reading localStorage itself throws when the browser blocks storage (some privacy settings).
const browserStorage = (): SaveStorage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/** The saved game, or why there is none. Never throws: the app starts a new game instead. */
export function restoreGame(storage: SaveStorage | null = browserStorage()): RestoreResult {
  if (storage === null) return { ok: false, reason: 'unavailable' };
  let text: string | null;
  try {
    text = storage.getItem(SAVE_KEY);
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
  if (text === null) return { ok: false, reason: 'empty' };

  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'corrupted' };
  }
  const result = fromSave(value);
  return result.ok ? result : { ok: false, reason: 'corrupted' };
}

interface AutosaveEnv {
  now(): number;
  storage: SaveStorage | null;
}

/**
 * Saves the game after every change. A running game is saved as paused at the moment of saving.
 * A failed save (storage full or blocked) calls `onFailure` once, so the page can say that
 * progress is not kept; the game itself goes on. Returns a function that stops saving.
 */
export function startAutosave(
  store: Store<GameState, GameAction>,
  onFailure: () => void,
  env: AutosaveEnv = { now: () => performance.now(), storage: browserStorage() },
): () => void {
  const save = (state: GameState): boolean => {
    if (env.storage === null) return false;
    try {
      env.storage.setItem(SAVE_KEY, JSON.stringify(toSave(state, env.now())));
      return true;
    } catch {
      return false;
    }
  };

  let failed = false;
  return store.subscribe((next) => {
    if (save(next) || failed) return;
    failed = true;
    onFailure();
  });
}
