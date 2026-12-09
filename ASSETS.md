# Assets

Third-party files shipped with the game and where they come from.

| File                                                    | Source                                | License                                                                                                                |
| ------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `public/legacy/img/iconmonstr-sound-thin.svg`           | [iconmonstr](https://iconmonstr.com/) | iconmonstr license (free use)                                                                                          |
| `public/legacy/img/iconmonstr-sound-off-thin.svg`       | [iconmonstr](https://iconmonstr.com/) | iconmonstr license (free use)                                                                                          |
| `public/sounds/sound.mp3`, `sound-two.mp3`, `sound.wav` | Unknown (added in 2022)               | Unknown; `sound-two.mp3` is tagged "Copyright Alan McKinney". Used only by `public/legacy/`, removed in #27 (ADR-0006) |

The new game's move sound is a tone made in code with Web Audio (ADR-0006), so it ships no sound file.

The icon `public/favicon.svg` was drawn for this project and is covered by the repository license.
