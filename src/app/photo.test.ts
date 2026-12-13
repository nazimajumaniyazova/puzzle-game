import { describe, expect, it } from 'vitest';

import type { PhotoStore, StoredPhoto } from './photo';
import { deletePhoto, loadPhoto, savePhoto } from './photo';

/** In-memory store; `broken` makes every call fail, like blocked or full IndexedDB. */
class FakePhotoStore implements PhotoStore {
  value: unknown;
  broken = false;

  get(): Promise<unknown> {
    return this.broken
      ? Promise.reject(new Error('InvalidStateError'))
      : Promise.resolve(this.value);
  }

  put(photo: StoredPhoto): Promise<void> {
    if (this.broken) return Promise.reject(new Error('QuotaExceededError'));
    this.value = photo;
    return Promise.resolve();
  }

  delete(): Promise<void> {
    if (this.broken) return Promise.reject(new Error('InvalidStateError'));
    this.value = undefined;
    return Promise.resolve();
  }
}

const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });
const bytes = (blob: Blob): Promise<number[]> =>
  blob.arrayBuffer().then((buffer) => Array.from(new Uint8Array(buffer)));

describe('loadPhoto, savePhoto and deletePhoto', () => {
  it('load the photo that was saved, until it is deleted', async () => {
    const store = new FakePhotoStore();
    await expect(loadPhoto(store)).resolves.toEqual({ ok: false, reason: 'empty' });
    await expect(savePhoto(store, jpeg)).resolves.toBe(true);
    // Bytes and type, not the Blob: Safari's private windows refuse Blobs in IndexedDB.
    expect(store.value).toEqual({ type: 'image/jpeg', bytes: await jpeg.arrayBuffer() });
    const read = await loadPhoto(store);
    if (!read.ok) throw new Error('the photo was not read back');
    expect(read.photo.type).toBe('image/jpeg');
    expect(await bytes(read.photo)).toEqual(await bytes(jpeg));
    await expect(deletePhoto(store)).resolves.toBe(true);
    await expect(loadPhoto(store)).resolves.toEqual({ ok: false, reason: 'empty' });
  });

  it.each([
    ['text', 'a photo'],
    ['a Blob', jpeg],
    ['bytes that are not an image', { type: 'application/json', bytes: new ArrayBuffer(2) }],
    ['an image type without bytes', { type: 'image/jpeg' }],
    ['an image type with bytes as a list', { type: 'image/jpeg', bytes: [255, 216] }],
  ])('call %s in the store corrupted', async (_name, value) => {
    const store = new FakePhotoStore();
    store.value = value;
    await expect(loadPhoto(store)).resolves.toEqual({ ok: false, reason: 'corrupted' });
  });

  it('report a store that fails or is missing, without throwing', async () => {
    const store = new FakePhotoStore();
    store.broken = true;
    await expect(loadPhoto(store)).resolves.toEqual({ ok: false, reason: 'unavailable' });
    await expect(savePhoto(store, jpeg)).resolves.toBe(false);
    await expect(deletePhoto(store)).resolves.toBe(false);
    await expect(loadPhoto(null)).resolves.toEqual({ ok: false, reason: 'unavailable' });
    await expect(savePhoto(null, jpeg)).resolves.toBe(false);
    // Nothing kept means nothing to forget.
    await expect(deletePhoto(null)).resolves.toBe(true);
  });
});
