import { readdirSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

// Old problem 12: nobody recorded where the 2022 sounds came from, so their license was unknown.
// Every image, sound or font shipped from public/ must now be named in ASSETS.md with its source.
const MEDIA = /\.(?:svg|png|jpe?g|gif|webp|ico|mp3|wav|ogg|woff2?)$/i;

const root = new URL('../', import.meta.url);
const assets = readFileSync(new URL('ASSETS.md', root), 'utf8');
const shipped = readdirSync(new URL('public/', root), { recursive: true, encoding: 'utf8' })
  // Windows lists paths with backslashes.
  .map((path) => path.replaceAll('\\', '/'))
  .filter((path) => MEDIA.test(path));

describe('ASSETS.md', () => {
  it('finds media files to check', () => {
    expect(shipped.length).toBeGreaterThan(0);
  });

  it.each(shipped)('names public/%s', (path) => {
    const name = path.split('/').at(-1) ?? path;
    expect(assets).toContain(name);
  });
});
