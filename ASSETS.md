# Assets

Third-party files shipped with the game and where they come from.
`test/assets.test.ts` fails if an image, sound or font in `public/` is not named here.

| File                                                                                          | Source                                                                                                                                 | License                      |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `public/favicon.svg`                                                                          | Drawn for this project                                                                                                                 | The repository's MIT license |
| `public/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`        | Rendered from `favicon.svg` for installing the game (ADR-0009)                                                                         | The repository's MIT license |
| `public/pictures/great-wave.webp`, `great-wave-thumb.webp`                                    | Katsushika Hokusai, _Under the Wave off Kanagawa_, ca. 1830–32, [The Met 45434](https://www.metmuseum.org/art/collection/search/45434) | CC0 (The Met Open Access)    |
| `public/pictures/wheat-field.webp`, `wheat-field-thumb.webp`                                  | Vincent van Gogh, _Wheat Field with Cypresses_, 1889, [The Met 436535](https://www.metmuseum.org/art/collection/search/436535)         | CC0 (The Met Open Access)    |
| `public/pictures/irises.webp`, `irises-thumb.webp`                                            | Vincent van Gogh, _Irises_, 1890, [The Met 436528](https://www.metmuseum.org/art/collection/search/436528)                             | CC0 (The Met Open Access)    |
| `public/pictures/boating.webp`, `boating-thumb.webp`                                          | Édouard Manet, _Boating_, 1874, [The Met 436947](https://www.metmuseum.org/art/collection/search/436947)                               | CC0 (The Met Open Access)    |
| Nunito, variable weight, Latin subset (`@fontsource-variable/nunito`, bundled into `assets/`) | The Nunito Project Authors, [googlefonts/nunito](https://github.com/googlefonts/nunito), packaged by Fontsource                        | SIL Open Font License 1.1    |
| Icons on the buttons (`lucide`, drawn into the page as SVG)                                   | Lucide Icons and Contributors, [lucide.dev](https://lucide.dev)                                                                        | ISC                          |

The pictures were made from The Met's full-size downloads: cropped to a square (left, top and
side in pixels of the original: Great Wave 170, 0, 2594; Wheat Field 910, 110, 2960; Irises 415,
0, 3172; Boating 600, 150, 2780), scaled to 1024 × 1024 and saved as WebP at quality 80 with
ffmpeg; the previews are the same squares at 128 × 128, quality 75.

The install icons were rendered once with Playwright's Chromium from the drawing in `favicon.svg`:
`icon-192.png` and `icon-512.png` as it is; `icon-maskable-512.png` with a square background and
the tiles scaled to 64% around the center, inside the circle a launcher may cut;
`apple-touch-icon.png` (180 px) with a square, opaque background, because iOS rounds the corners
itself and turns transparent ones black.

The README's `docs/demo.gif` is not shipped with the game: it is a recording of the production
build that `pnpm demo` (`scripts/record-demo.ts`) makes with Playwright's Chromium and turns into
a GIF with ffmpeg, on a board with a single optimal solution so the hint is always the same.

The move sound is a tone made in code with Web Audio (ADR-0006), so the game ships no sound file.

The 2022 version shipped two iconmonstr icons (iconmonstr license) and three sounds of unknown
origin, one tagged "Copyright Alan McKinney". They were removed with the 2022 game in v2.0.0
(ADR-0006); the `v1.0.0` tag keeps them.
