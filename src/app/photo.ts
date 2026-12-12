/**
 * The photo as IndexedDB keeps it: its bytes and type rather than the Blob itself, because
 * Safari's private windows refuse to store Blobs ("Error preparing Blob/File data").
 */
export interface StoredPhoto {
  readonly type: string;
  readonly bytes: ArrayBuffer;
}

/**
 * The player's photo, kept in IndexedDB under one key (ADR-0008). The interface is the three
 * calls the app makes; tests pass an in-memory fake, and the e2e tests run the real IndexedDB in
 * three browsers.
 */
export interface PhotoStore {
  get(): Promise<unknown>;
  put(photo: StoredPhoto): Promise<void>;
  delete(): Promise<void>;
}

export type PhotoRead =
  | { readonly ok: true; readonly photo: Blob }
  | { readonly ok: false; readonly reason: 'unavailable' | 'empty' | 'corrupted' };

const DATABASE = 'puzzle-game';
const STORE = 'photo';
// Only the last photo is kept: a new one replaces it under the same key.
const KEY = 'last';

const settle = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDB request failed'));
    };
  });

/**
 * IndexedDB as a `PhotoStore`, or null where the browser has none. The database is opened on the
 * first call, so a player who never picks a photo never creates it. Every failure, including a
 * blocked or full database, arrives as a rejected promise.
 */
export function browserPhotoStore(): PhotoStore | null {
  if (typeof indexedDB === 'undefined') return null;
  let database: Promise<IDBDatabase> | undefined;
  const open = (): Promise<IDBDatabase> => {
    database ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE);
      };
      settle(request).then(resolve, reject);
    });
    return database;
  };
  const run = async <T>(
    mode: IDBTransactionMode,
    call: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> => settle(call((await open()).transaction(STORE, mode).objectStore(STORE)));
  return {
    get: () => run('readonly', (store) => store.get(KEY)),
    put: (photo) => run('readwrite', (store) => store.put(photo, KEY)).then(() => undefined),
    delete: () => run('readwrite', (store) => store.delete(KEY)).then(() => undefined),
  };
}

/** The kept photo, or why there is none. Never throws. */
export async function loadPhoto(store: PhotoStore | null): Promise<PhotoRead> {
  if (store === null) return { ok: false, reason: 'unavailable' };
  let value: unknown;
  try {
    value = await store.get();
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
  if (value === undefined) return { ok: false, reason: 'empty' };
  if (typeof value !== 'object' || value === null) return { ok: false, reason: 'corrupted' };
  // Any object may be read field by field as unknown; each field is checked before use.
  const { type, bytes } = value as Partial<Record<keyof StoredPhoto, unknown>>;
  return typeof type === 'string' && type.startsWith('image/') && bytes instanceof ArrayBuffer
    ? { ok: true, photo: new Blob([bytes], { type }) }
    : { ok: false, reason: 'corrupted' };
}

/** Keeps `photo` in place of the last one; false when the browser refuses. */
export async function savePhoto(store: PhotoStore | null, photo: Blob): Promise<boolean> {
  try {
    await store?.put({ type: photo.type, bytes: await photo.arrayBuffer() });
    return store !== null;
  } catch {
    return false;
  }
}

/** Removes the kept photo; true when none is left, false when the browser refuses. */
export async function deletePhoto(store: PhotoStore | null): Promise<boolean> {
  try {
    await store?.delete();
    return true;
  } catch {
    return false;
  }
}
