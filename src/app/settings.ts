import type { SaveStorage } from './storage';
import { browserStorage, readJson, writeJson } from './storage';

/** The player's preferences; the theme joins them in #24. */
export interface Settings {
  readonly sound: boolean;
}

export const SETTINGS_KEY = 'puzzle-game:settings:v1';

export const DEFAULT_SETTINGS: Settings = { sound: true };

/**
 * The stored settings. Each field is checked on its own and falls back to its default, so a field
 * added later does not reset the others. Unlike a broken save, a broken setting gets no notice:
 * the player sees the toggle and can set it again.
 */
export function loadSettings(storage: SaveStorage | null = browserStorage()): Settings {
  const read = readJson(storage, SETTINGS_KEY);
  if (!read.ok || typeof read.value !== 'object' || read.value === null) return DEFAULT_SETTINGS;
  // Any object may be read field by field as unknown; each field is checked before use.
  const { version, sound } = read.value as Partial<Record<'version' | keyof Settings, unknown>>;
  if (version !== 1) return DEFAULT_SETTINGS;
  return { sound: typeof sound === 'boolean' ? sound : DEFAULT_SETTINGS.sound };
}

/** Stores the settings; false when the browser refuses. */
export function saveSettings(
  settings: Settings,
  storage: SaveStorage | null = browserStorage(),
): boolean {
  return writeJson(storage, SETTINGS_KEY, { version: 1, ...settings });
}
