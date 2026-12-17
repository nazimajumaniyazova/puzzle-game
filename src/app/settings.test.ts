import { describe, expect, it } from 'vitest';

import { FakeStorage } from '../../test/fake-storage';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, SETTINGS_KEY } from './settings';

describe('loadSettings and saveSettings', () => {
  it('load what was saved', () => {
    const storage = new FakeStorage();
    const settings = {
      sound: false,
      moveSound: 'Glass',
      theme: 'dark',
      tileColor: 'Rose',
      picture: 'irises',
      numbers: false,
    } as const;
    expect(saveSettings(settings, storage)).toBe(true);
    expect(loadSettings(storage)).toEqual(settings);
  });

  it('start with sound on, the system theme and numbered tiles', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      sound: true,
      moveSound: 'Tile slide',
      theme: 'system',
      tileColor: 'Violet',
      picture: 'none',
      numbers: true,
    });
    expect(loadSettings(new FakeStorage())).toEqual(DEFAULT_SETTINGS);
  });

  it.each(['unknown', 'By tile color'])('keeps mute and uses the default for %s', (moveSound) => {
    const storage = new FakeStorage();
    storage.setItem(SETTINGS_KEY, JSON.stringify({ version: 1, sound: false, moveSound }));
    expect(loadSettings(storage)).toEqual({ ...DEFAULT_SETTINGS, sound: false });
  });

  it.each([
    ['text that is not JSON', '{"version":'],
    ['another version', '{"version":2,"sound":false}'],
    ['a list', '[false]'],
  ])('fall back to the defaults for %s', (_name, text) => {
    const storage = new FakeStorage();
    storage.setItem(SETTINGS_KEY, text);
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);
  });

  // Each field falls back on its own, so a setting added later does not reset the others.
  it('keep the valid fields and default the rest', () => {
    const storage = new FakeStorage();
    const loaded = (text: string) => {
      storage.setItem(SETTINGS_KEY, text);
      return loadSettings(storage);
    };
    expect(loaded('{"version":1,"sound":"off","theme":"light"}')).toEqual({
      ...DEFAULT_SETTINGS,
      theme: 'light',
    });
    expect(loaded('{"version":1,"sound":false,"theme":"pink"}')).toEqual({
      ...DEFAULT_SETTINGS,
      sound: false,
    });
    // Saved before themes and pictures existed.
    expect(loaded('{"version":1,"sound":false}')).toEqual({ ...DEFAULT_SETTINGS, sound: false });
    expect(loaded('{"version":1,"picture":"mona-lisa","numbers":"no"}')).toEqual(DEFAULT_SETTINGS);
    // The photo itself lives in IndexedDB; the settings only say that the tiles show it.
    expect(loaded('{"version":1,"picture":"photo"}')).toEqual({
      ...DEFAULT_SETTINGS,
      picture: 'photo',
    });
    expect(loaded('{"version":1,"picture":"boating","numbers":false}')).toEqual({
      ...DEFAULT_SETTINGS,
      picture: 'boating',
      numbers: false,
    });
  });

  it('use the defaults when storage throws or is missing, without throwing', () => {
    const storage = new FakeStorage();
    storage.broken = true;
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(saveSettings(DEFAULT_SETTINGS, storage)).toBe(false);
  });
});
