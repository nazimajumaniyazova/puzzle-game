import { fc, test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import { FakeStorage } from '../../test/fake-storage';
import { loadStreak, saveStreak, STREAK_KEY } from './streak';

describe('loadStreak and saveStreak', () => {
  it('load what was saved', () => {
    const storage = new FakeStorage();
    expect(saveStreak({ day: '2026-12-17', days: 3 }, storage)).toBe(true);
    expect(loadStreak(storage)).toEqual({ day: '2026-12-17', days: 3 });
  });

  it('start with no streak', () => {
    expect(loadStreak(new FakeStorage())).toBeUndefined();
  });

  it.each([
    ['text that is not JSON', '{"version":'],
    ['another version', '{"version":2,"day":"2026-12-17","days":3}'],
    ['a day that is not a date', '{"version":1,"day":"yesterday","days":3}'],
    ['no days', '{"version":1,"day":"2026-12-17","days":0}'],
    ['part of a day', '{"version":1,"day":"2026-12-17","days":1.5}'],
  ])('forget %s, which only costs a streak', (_name, text) => {
    const storage = new FakeStorage();
    storage.setItem(STREAK_KEY, text);
    expect(loadStreak(storage)).toBeUndefined();
  });

  it('do without storage, without throwing', () => {
    const storage = new FakeStorage();
    storage.broken = true;
    expect(loadStreak(storage)).toBeUndefined();
    expect(loadStreak(null)).toBeUndefined();
    expect(saveStreak({ day: '2026-12-17', days: 1 }, storage)).toBe(false);
  });

  test.prop([fc.jsonValue()])('never throw on any JSON', (value) => {
    const storage = new FakeStorage();
    storage.setItem(STREAK_KEY, JSON.stringify(value));
    expect(() => loadStreak(storage)).not.toThrow();
  });
});
