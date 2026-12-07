import type { GameAction, GameState } from '../core/index';
import { fromSave, toSave } from '../core/index';
import type { SaveStorage } from './storage';
import { browserStorage, readJson, writeJson } from './storage';
import type { Store } from './store';

/**
 * The format version is in the key as well as in the data. When the format changes, the new code
 * reads the old key, converts it, writes the new key and removes the old one. Until then there is
 * nothing to migrate, so no migration code exists yet.
 */
export const SAVE_KEY = 'puzzle-game:save:v1';

export type RestoreResult =
  | { readonly ok: true; readonly state: GameState }
  | { readonly ok: false; readonly reason: 'unavailable' | 'empty' | 'corrupted' };

/** The saved game, or why there is none. Never throws: the app starts a new game instead. */
export function restoreGame(storage: SaveStorage | null = browserStorage()): RestoreResult {
  const read = readJson(storage, SAVE_KEY);
  if (!read.ok) return read;
  const result = fromSave(read.value);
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
  let failed = false;
  return store.subscribe((next) => {
    if (writeJson(env.storage, SAVE_KEY, toSave(next, env.now())) || failed) return;
    failed = true;
    onFailure();
  });
}
