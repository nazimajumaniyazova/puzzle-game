/** The part of `localStorage` the app uses; tests pass an in-memory fake. */
export type SaveStorage = Pick<Storage, 'getItem' | 'setItem'>;

export type ReadResult =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly reason: 'unavailable' | 'empty' | 'corrupted' };

// Reading localStorage itself throws when the browser blocks storage (some privacy settings).
export const browserStorage = (): SaveStorage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/** Parsed JSON under `key`, or why there is none. Never throws; the caller checks the value. */
export function readJson(storage: SaveStorage | null, key: string): ReadResult {
  if (storage === null) return { ok: false, reason: 'unavailable' };
  let text: string | null;
  try {
    text = storage.getItem(key);
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
  if (text === null) return { ok: false, reason: 'empty' };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, reason: 'corrupted' };
  }
}

/** Stores `value` as JSON under `key`; false when storage is blocked or full. */
export function writeJson(storage: SaveStorage | null, key: string, value: unknown): boolean {
  if (storage === null) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
