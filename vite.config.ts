import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { Plugin } from 'vite';
import { defineConfig } from 'vite';

// GitHub Pages cannot send response headers, so the policy travels in a <meta> tag. Only the
// production build gets it: the dev server's hot reload injects inline scripts and opens a
// WebSocket, which the policy would block.
const CSP =
  "default-src 'self'; img-src 'self' blob: data:; worker-src 'self'; object-src 'none'; base-uri 'self'";

const contentSecurityPolicy = (): Plugin => ({
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
      // First in <head>, so the policy is in force before anything it covers loads.
      injectTo: 'head-prepend',
    },
  ],
});

const fromRoot = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

/** The files in public/, relative to it, with their contents. */
const publicFiles = (): { readonly name: string; readonly content: Buffer }[] =>
  readdirSync(fromRoot('public'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const path = `${entry.parentPath}/${entry.name}`;
      const name = path.slice(fromRoot('public').length + 1).replaceAll('\\', '/');
      return { name, content: readFileSync(path) };
    });

/** A short id that changes whenever any of the files, or their names, change. */
const idOf = (
  files: readonly { readonly name: string; readonly content: string | Uint8Array }[],
) => {
  const hash = createHash('sha256');
  for (const { name, content } of [...files].sort((a, b) => a.name.localeCompare(b.name))) {
    hash.update(name).update('\0').update(content).update('\0');
  }
  return hash.digest('hex').slice(0, 12);
};

/**
 * Builds src/sw.ts at the fixed URL sw.js (ADR-0009) and writes at its top the files of this build
 * and ids for its caches. The browser compares sw.js byte by byte to find a new version, so any
 * change to the build changes the id and the worker with it.
 */
const serviceWorker = (): Plugin => ({
  name: 'service-worker',
  apply: 'build',
  buildStart() {
    this.emitFile({ type: 'chunk', id: fromRoot('src/sw.ts'), fileName: 'sw.js' });
  },
  generateBundle: {
    // After Vite has written index.html into the bundle.
    order: 'post',
    handler(_options, bundle) {
      const worker = bundle['sw.js'];
      if (worker?.type !== 'chunk') throw new Error('sw.js is missing from the bundle');
      const built = Object.values(bundle)
        .filter((file) => file !== worker)
        .map((file) => ({
          name: file.fileName,
          content: file.type === 'chunk' ? file.code : file.source,
        }));
      // The pictures are cached when chosen, not with the build: few players open all four.
      const isPicture = (file: { readonly name: string }) => file.name.startsWith('pictures/');
      const copied = publicFiles();
      const app = [...built, ...copied.filter((file) => !isPicture(file))];
      const build = {
        id: idOf(app),
        files: app.map((file) => file.name).sort(),
        pictures: idOf(copied.filter(isPicture)),
      };
      worker.code = `const BUILD = ${JSON.stringify(build)};\n${worker.code}`;
    },
  },
});

export default defineConfig({
  // GitHub Pages serves the project under /puzzle-game/.
  base: '/puzzle-game/',
  plugins: [contentSecurityPolicy(), serviceWorker()],
});
