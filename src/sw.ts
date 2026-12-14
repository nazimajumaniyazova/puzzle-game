// The service worker (ADR-0009). It keeps one build of the game in a cache of its own, so the game
// loads and plays with no network after one visit, and drops older builds once a new one takes
// over. The built-in pictures have a cache of their own, filled when a picture is first chosen.

/** Written at the top of sw.js by the build (vite.config.ts), so it always matches the build. */
declare const BUILD: {
  /** Changes whenever any file of the build changes. */
  readonly id: string;
  /** Every file the page can need, relative to the scope, index.html included. */
  readonly files: readonly string[];
  /** Changes whenever a built-in picture changes. */
  readonly pictures: string;
};
// This file runs as a service worker, whose global scope the WebWorker types call a plain worker.
declare const self: ServiceWorkerGlobalScope;

const APP = `app-${BUILD.id}`;
const PICTURES = `pictures-${BUILD.pictures}`;
const scoped = (path: string): URL => new URL(path, self.registration.scope);
const PAGE = scoped('index.html');
const PICTURE_PATH = scoped('pictures/').pathname;

self.addEventListener('install', (event) => {
  // 'reload' skips the HTTP cache, so a file kept from an older visit cannot join this build.
  const requests = BUILD.files.map((file) => new Request(scoped(file), { cache: 'reload' }));
  event.waitUntil(caches.open(APP).then((cache) => cache.addAll(requests)));
});

self.addEventListener('activate', (event) => {
  const stale = (name: string): boolean => name !== APP && name !== PICTURES;
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter(stale).map((name) => caches.delete(name))))
      // On the first visit the page that registered the worker gets offline play at once.
      .then(() => self.clients.claim()),
  );
});

// The page sends this when no game is in progress (src/app/offline.ts).
self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') void self.skipWaiting();
});

// Each file is cached once, so a Vary header (Origin, from some servers) only gets in the way: a
// module script asks with an Origin header, which the request that cached it did not have.
const MATCH = { ignoreVary: true };

/** The cached answer, or the network's when the cache has none. */
const cached = async (cacheName: string, key: Request | URL, request: Request) => {
  const cache = await caches.open(cacheName);
  return (await cache.match(key, MATCH)) ?? fetch(request);
};

/** A built-in picture: kept the first time it is loaded, so it is there offline next time. */
const picture = async (request: Request) => {
  const cache = await caches.open(PICTURES);
  const kept = await cache.match(request, MATCH);
  if (kept !== undefined) return kept;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  // The page, with or without a puzzle link in its query, is the cached index.html.
  const isPage = url.pathname === scoped('').pathname || url.pathname === PAGE.pathname;
  if (request.mode === 'navigate' && isPage) {
    event.respondWith(cached(APP, PAGE, request));
  } else if (url.pathname.startsWith(PICTURE_PATH)) {
    event.respondWith(picture(request));
  } else {
    event.respondWith(cached(APP, request, request));
  }
});
