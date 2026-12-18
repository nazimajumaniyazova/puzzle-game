// From theme.ts, not ui/index: the index also loads board.ts, which reads Element at import and
// so breaks anything that runs without a DOM, such as this module's tests.
import type { PictureChoice } from '../ui/pictures';
import { PICTURE_CHOICES } from '../ui/pictures';
import type { MoveSound } from '../ui/sound';
import { DEFAULT_MOVE_SOUND, MOVE_SOUNDS } from '../ui/sound';
import type { Theme } from '../ui/theme';
import { THEMES } from '../ui/theme';
import type { TileColor } from '../ui/tile-color';
import { TILE_COLORS } from '../ui/tile-color';
import type { SaveStorage } from './storage';
import { browserStorage, readJson, writeJson } from './storage';

/** The player's preferences. */
export interface Settings {
  readonly sound: boolean;
  readonly moveSound: MoveSound;
  readonly theme: Theme;
  readonly tileColor: TileColor;
  /** What the tiles show. */
  readonly picture: PictureChoice;
  /** Whether a picture's tiles also show their numbers. */
  readonly numbers: boolean;
}

export const SETTINGS_KEY = 'puzzle-game:settings:v1';

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  moveSound: DEFAULT_MOVE_SOUND,
  theme: 'system',
  tileColor: 'Violet',
  picture: 'none',
  numbers: true,
};

const KNOWN_THEMES: ReadonlySet<unknown> = new Set(THEMES);
const isTheme = (value: unknown): value is Theme => KNOWN_THEMES.has(value);
const KNOWN_PICTURES: ReadonlySet<unknown> = new Set(PICTURE_CHOICES);
const isPicture = (value: unknown): value is PictureChoice => KNOWN_PICTURES.has(value);

/**
 * The stored settings. Each field is checked on its own and falls back to its default, so a field
 * added later does not reset the others. Unlike a broken save, a broken setting gets no notice:
 * the player sees the toggle and can set it again.
 */
export function loadSettings(storage: SaveStorage | null = browserStorage()): Settings {
  const read = readJson(storage, SETTINGS_KEY);
  if (!read.ok || typeof read.value !== 'object' || read.value === null) return DEFAULT_SETTINGS;
  // Any object may be read field by field as unknown; each field is checked before use.
  const { version, sound, moveSound, theme, tileColor, picture, numbers } = read.value as Partial<
    Record<'version' | keyof Settings, unknown>
  >;
  if (version !== 1) return DEFAULT_SETTINGS;
  return {
    moveSound: MOVE_SOUNDS.find((name) => name === moveSound) ?? DEFAULT_SETTINGS.moveSound,
    sound: typeof sound === 'boolean' ? sound : DEFAULT_SETTINGS.sound,
    theme: isTheme(theme) ? theme : DEFAULT_SETTINGS.theme,
    tileColor: TILE_COLORS.find((name) => name === tileColor) ?? DEFAULT_SETTINGS.tileColor,
    picture: isPicture(picture) ? picture : DEFAULT_SETTINGS.picture,
    numbers: typeof numbers === 'boolean' ? numbers : DEFAULT_SETTINGS.numbers,
  };
}

/** Stores the settings; false when the browser refuses. */
export function saveSettings(
  settings: Settings,
  storage: SaveStorage | null = browserStorage(),
): boolean {
  return writeJson(storage, SETTINGS_KEY, { version: 1, ...settings });
}
