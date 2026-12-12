import { describe, expect, it } from 'vitest';

import { FakeStorage } from '../../test/fake-storage';
import type { Records } from '../core/index';
import { LEGACY_RECORDS_KEY, loadRecords, RECORDS_KEY, saveRecords } from './records';

const RECORDS: Records = { classic: { '4x4': { timeMs: 90_000, moves: 120, solved: 3 } } };

describe('loadRecords and saveRecords', () => {
  it('load what was saved', () => {
    const storage = new FakeStorage();
    expect(saveRecords(RECORDS, storage)).toBe(true);
    expect(loadRecords(storage)).toEqual({ ok: true, records: RECORDS });
  });

  it('start with no records', () => {
    expect(loadRecords(new FakeStorage())).toEqual({ ok: true, records: {} });
  });

  it.each([
    ['text that is not JSON', '{"version":'],
    ['JSON that is not records', '{"version":1,"bests":{"4x4":{"timeMs":-1,"moves":1}}}'],
  ])('report %s as corrupted', (_name, text) => {
    const storage = new FakeStorage();
    storage.setItem(RECORDS_KEY, text);
    expect(loadRecords(storage)).toEqual({ ok: false, reason: 'corrupted' });
  });

  it('report storage that throws or is missing, without throwing', () => {
    const storage = new FakeStorage();
    storage.broken = true;
    expect(loadRecords(storage)).toEqual({ ok: false, reason: 'unavailable' });
    expect(loadRecords(null)).toEqual({ ok: false, reason: 'unavailable' });
    expect(saveRecords(RECORDS, storage)).toBe(false);
    expect(saveRecords(RECORDS, null)).toBe(false);
  });

  it('read the records of v2.1.0 from their old key until new ones are saved', () => {
    const storage = new FakeStorage();
    storage.setItem(LEGACY_RECORDS_KEY, '{"version":1,"bests":{"4x4":{"timeMs":9,"moves":12}}}');
    expect(loadRecords(storage)).toEqual({
      ok: true,
      records: { classic: { '4x4': { timeMs: 9, moves: 12, solved: 1 } } },
    });
    expect(saveRecords(RECORDS, storage)).toBe(true);
    expect(loadRecords(storage)).toEqual({ ok: true, records: RECORDS });
  });
});
