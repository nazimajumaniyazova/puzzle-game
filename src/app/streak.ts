import type { Streak } from '../core/index';
import type { SaveStorage } from './storage';
import { browserStorage, readJson, writeJson } from './storage';

/** The daily streak, kept apart from the records, whose format it would otherwise change. */
export const STREAK_KEY = 'puzzle-game:streak:v1';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The stored streak, or none. A broken one is forgotten without a notice: it is only a count. */
export function loadStreak(storage: SaveStorage | null = browserStorage()): Streak | undefined {
  const read = readJson(storage, STREAK_KEY);
  if (!read.ok || typeof read.value !== 'object' || read.value === null) return undefined;
  // Any object may be read field by field as unknown; each field is checked before use.
  const { version, day, days } = read.value as Partial<Record<'version' | keyof Streak, unknown>>;
  if (version !== 1 || typeof day !== 'string' || !DAY.test(day)) return undefined;
  if (typeof days !== 'number' || !Number.isInteger(days) || days < 1) return undefined;
  return { day, days };
}

/** Stores the streak; false when the browser refuses. */
export function saveStreak(
  streak: Streak,
  storage: SaveStorage | null = browserStorage(),
): boolean {
  return writeJson(storage, STREAK_KEY, { version: 1, ...streak });
}
