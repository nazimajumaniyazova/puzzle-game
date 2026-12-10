# Assets

Third-party files shipped with the game and where they come from: none at the moment.
`test/assets.test.ts` fails if an image, sound or font in `public/` is not named here.

| File                 | Source                 | License                      |
| -------------------- | ---------------------- | ---------------------------- |
| `public/favicon.svg` | Drawn for this project | The repository's MIT license |

The move sound is a tone made in code with Web Audio (ADR-0006), so the game ships no sound file.

The 2022 version shipped two iconmonstr icons (iconmonstr license) and three sounds of unknown
origin, one tagged "Copyright Alan McKinney". They were removed with the 2022 game in v2.0.0
(ADR-0006); the `v1.0.0` tag keeps them.
