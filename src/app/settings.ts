// From theme.ts, not ui/index: the index also loads board.ts, which reads Element at import and
// so breaks anything that runs without a DOM, such as this module's tests.
import type { Theme } from '../ui/theme';
import { THEMES } from '../ui/theme';
import type { SaveStorage } from './storage';
import { browserStorage, readJson, writeJson } from './storage';

/** The player's preferences. */
export interface Settings {
  readonly sound: boolean;
  readonly theme: Theme;
}

export const SETTINGS_KEY = 'puzzle-game:settings:v1';

export const DEFAULT_SETTINGS: Settings = { sound: true, theme: 'system' };

const KNOWN_THEMES: ReadonlySet<unknown> = new Set(THEMES);
const isTheme = (value: unknown): value is Theme => KNOWN_THEMES.has(value);

/**
 * The stored settings. Each field is checked on its own and falls back to its default, so a field
 * added later does not reset the others. Unlike a broken save, a broken setting gets no notice:
 * the player sees the toggle and can set it again.
 */
export function loadSettings(storage: SaveStorage | null = browserStorage()): Settings {
  const read = readJson(storage, SETTINGS_KEY);
  if (!read.ok || typeof read.value !== 'object' || read.value === null) return DEFAULT_SETTINGS;
  // Any object may be read field by field as unknown; each field is checked before use.
  const { version, sound, theme } = read.value as Partial<
    Record<'version' | keyof Settings, unknown>
  >;
  if (version !== 1) return DEFAULT_SETTINGS;
  return {
    sound: typeof sound === 'boolean' ? sound : DEFAULT_SETTINGS.sound,
    theme: isTheme(theme) ? theme : DEFAULT_SETTINGS.theme,
  };
}

/** Stores the settings; false when the browser refuses. */
export function saveSettings(
  settings: Settings,
  storage: SaveStorage | null = browserStorage(),
): boolean {
  return writeJson(storage, SETTINGS_KEY, { version: 1, ...settings });
}
