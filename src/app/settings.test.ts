import { describe, expect, it } from 'vitest';

import { FakeStorage } from '../../test/fake-storage';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, SETTINGS_KEY } from './settings';

describe('loadSettings and saveSettings', () => {
  it('load what was saved', () => {
    const storage = new FakeStorage();
    expect(saveSettings({ sound: false }, storage)).toBe(true);
    expect(loadSettings(storage)).toEqual({ sound: false });
  });

  it('start with sound on', () => {
    expect(DEFAULT_SETTINGS).toEqual({ sound: true });
    expect(loadSettings(new FakeStorage())).toEqual(DEFAULT_SETTINGS);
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
    storage.setItem(SETTINGS_KEY, '{"version":1,"sound":"off"}');
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);
    storage.setItem(SETTINGS_KEY, '{"version":1,"sound":false,"unknown":1}');
    expect(loadSettings(storage)).toEqual({ sound: false });
  });

  it('use the defaults when storage throws or is missing, without throwing', () => {
    const storage = new FakeStorage();
    storage.broken = true;
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(saveSettings({ sound: true }, storage)).toBe(false);
  });
});
