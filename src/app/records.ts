import type { Records } from '../core/index';
import { recordsFromSave, recordsToSave } from '../core/index';
import type { SaveStorage } from './storage';
import { browserStorage, readJson, writeJson } from './storage';

/** Kept apart from the saved game: a new game replaces the save, but records stay. */
export const RECORDS_KEY = 'puzzle-game:records:v2';
/**
 * Where v2.1.0 kept its records. Read until records are saved under the new key, and left in
 * place: it is a few bytes, and an older version of the game can still read it.
 */
export const LEGACY_RECORDS_KEY = 'puzzle-game:records:v1';

export type RecordsResult =
  | { readonly ok: true; readonly records: Records }
  | { readonly ok: false; readonly reason: 'unavailable' | 'corrupted' };

/** The stored records; none yet means empty records. Never throws. */
export function loadRecords(storage: SaveStorage | null = browserStorage()): RecordsResult {
  const current = readJson(storage, RECORDS_KEY);
  const read =
    !current.ok && current.reason === 'empty' ? readJson(storage, LEGACY_RECORDS_KEY) : current;
  if (!read.ok) {
    return read.reason === 'empty' ? { ok: true, records: {} } : { ok: false, reason: read.reason };
  }
  const records = recordsFromSave(read.value);
  return records === undefined ? { ok: false, reason: 'corrupted' } : { ok: true, records };
}

/** Stores the records; false when the browser refuses. */
export function saveRecords(
  records: Records,
  storage: SaveStorage | null = browserStorage(),
): boolean {
  return writeJson(storage, RECORDS_KEY, recordsToSave(records));
}
