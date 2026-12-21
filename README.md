# Sliding Puzzle

A sliding puzzle from 3×3 to 8×8 that only deals boards you can solve, and can show you the
shortest way to solve them. It plays offline and installs on a phone.

![A 4×4 game: a wasted move and back, a few moves, a hint on tile 6, then the win dialog with 13 moves against an optimum of 11 and two of three stars](docs/demo.gif)

**[Play](https://nazimajumaniyazova.github.io/puzzle-game/)**

## Features

- **Only solvable boards**, from 3×3 to 8×8, by a rule the tests prove (see below).
- **Hints and the optimum.** A hint lights up the next tile to move. After a win the game shows
  the shortest solution from the starting board, compares it with your moves, rates the game
  with one to three stars and can play the solution back. "Solve for me" finishes the game for you.
- **Daily puzzle.** The same board for everyone each day (UTC), with a result to share and a
  streak of days in a row in Records.
- **Share a board.** A link opens the exact puzzle you are playing, from its first move.
- **Lab.** Arrange any board by hand or paste a link, see why it can or cannot be solved, and get
  its shortest solution.
- **Pictures.** Play with one of four public domain paintings cut across the tiles, or with your
  own photo, which never leaves your device. Peek shows the whole picture.
- **Nothing gets lost.** The game saves after every move and keeps your best time and moves for
  each size; pause stops the clock.
- **Offline and installable.** After one visit it loads with no network, and it can be added to
  the home screen like an app. A new version never interrupts a game.
- **Your look and sound.** Light and dark themes, three tile colors, ten move sounds to preview
  in Settings, and animation that follows the system's reduced-motion setting.
- **Accessible.** Every tile is a button named by its number and place, the keyboard reaches
  everything, and a screen reader hears each move and the win. axe checks every screen in CI.

Version 1 was my RS School "Gem Puzzle" from 2022 (the `v1.0.0` tag). Version 2 rewrites it with
a pure TypeScript core and tests, and fixes the twelve problems of the old code, each with a
regression test.

## Controls

| Action      | Mouse or touch                         | Keyboard                        |
| ----------- | -------------------------------------- | ------------------------------- |
| Move        | Click a tile: its row or column slides | Arrow keys or WASD              |
| Move        | Swipe the board the way the tiles go   |                                 |
| Undo / redo | Undo and Redo buttons                  | Ctrl+Z / Ctrl+Shift+Z or Ctrl+Y |
| Hint        | Hint button                            | H                               |
| Pause       | Pause button                           |                                 |

A key names the way a tile travels: Left slides the tile on the right of the blank into it. On a
Mac, Cmd works in place of Ctrl.

## How it works

### How solvability is proven

A board is solvable when the blank can slide its way back to the solved order. The game decides
this with the parity rule from 2022, generalized from square boards to any `rows × cols`:

- **Odd width:** solvable when the number of inversions (pairs of tiles in the wrong order,
  reading row by row and skipping the blank) is even.
- **Even width:** solvable when the inversions plus the blank's row counted from the bottom is odd.

A rule is only as good as its proof, so the tests prove it rather than sample it:

1. **By exhaustion.** For every board size up to 9 cells (2×2, 2×3, 3×2, 2×4, 4×2 and 3×3), a
   breadth-first search starts from the solved board and finds every board that legal moves can
   reach. The rule must agree with the search on every permutation: all 362,880 of them for 3×3,
   exactly half of which are reachable. The counts and the hardest 3×3 positions (31 moves) are
   checked against numbers computed beforehand by an independent script.
2. **By properties** on random boards of every size from 2×2 to 8×8, including rectangles, where
   exhaustion is out of reach: legal moves never change the verdict, a board made by random moves
   from the solved one is always solvable, and swapping any two tiles always flips the verdict.

New boards are a uniform shuffle of all cells. When the result is unsolvable, tiles 1 and 2 swap
places, which makes it solvable. Every solvable board can be reached in exactly two ways (from
itself and from one unsolvable board), so every solvable board is equally likely. An exhaustive
test checks that count on every permutation up to 3×3. The reasoning is in
[ADR-0002](docs/adr/0002-board-generation.md).

### The solver

The solver runs in a Web Worker, so the page never waits for it
([ADR-0004](docs/adr/0004-solver-strategy.md)).

- **Up to 4×4, optimal.** IDA\* with Manhattan distance and linear conflict, on typed arrays. For
  4×4 the worker also builds three additive pattern databases (the tiles split 5-5-5, after Korf
  and Felner, 2002) when the first 4×4 game starts; with them the search is more than 40 times
  faster.
- **5×5 and larger, or when time runs out, constructive.** It places the top row and the left
  column, shrinking the board until 3×3 is left, which it solves optimally. Instant, but longer
  than the optimum.
- A hint searches for up to a second and says whether its move is "optimal" or a "strategy" move.

Tests check that every solution reaches the solved board, that the optimal length equals the
breadth-first distance (the two hardest 3×3 boards included), and that the search's estimate never
exceeds the true distance on any board of up to 9 cells, which is what makes IDA\* optimal.

| Measured on a laptop ([docs/performance.md](docs/performance.md))  | Time             |
| ------------------------------------------------------------------ | ---------------- |
| The hardest 3×3 boards (31 moves), optimal                         | under 5 ms       |
| 4×4, 25 benchmark boards, optimal with the tables: median, slowest | 125 ms, 2.5 s    |
| The same boards without the tables: median, slowest                | 4.0 s, over 60 s |
| Building the 4×4 tables, once, in the worker                       | 4.4 s            |
| 8×8, constructive, slowest of ten boards                           | 82 ms            |

### Architecture

A pure core holds every rule; the browser parts are thin layers around it
([docs/architecture.md](docs/architecture.md)).

```mermaid
flowchart TD
  app["app<br/>store, effects, bootstrap"]
  ui["ui<br/>render, animation, input, dialogs, sound"]
  worker["solver/worker.ts<br/>Web Worker"]
  solver["solver<br/>IDA*, pattern databases, constructive"]
  core["core<br/>pure game logic"]
  sw["sw.ts<br/>service worker"]

  app --> ui
  app --> core
  app -. "messages" .-> worker
  worker --> solver
  ui --> core
  solver --> core
  app -. "registers" .-> sw
```

- **No framework** ([ADR-0001](docs/adr/0001-architecture-and-state.md)): one screen, a reducer,
  a 40-line store and a render function. The game is 17 kB of JavaScript after compression.
- **The core is pure**: no DOM, timers, `Math.random` or `Date`. Time arrives in actions and
  randomness through a seed. The compiler and ESLint enforce the layers.
- **Expected failures are values.** A broken link, a corrupted save or an unreadable photo comes
  back as a typed result with a clear message; nothing throws.
- **Every decision has an [ADR](docs/adr/README.md)**, from the board generator to offline play.

### Lighthouse

Audited by hand on the deployed game (v2.3.0) on 2026-12-14 with Lighthouse 13.8.0, three runs
for each profile; every run gave the same scores.

| Category         | Mobile | Desktop |
| ---------------- | -----: | ------: |
| Performance      |    100 |      99 |
| Accessibility    |    100 |     100 |
| Best Practices   |    100 |     100 |
| SEO              |    100 |     100 |
| Agentic Browsing |    100 |      97 |

Mobile loads its largest content in 1.0 s with 20 ms of blocking time and no layout shift. On
desktop the page shifts once (CLS 0.08, under the 0.1 that counts as good): the page centers the
game vertically, and before the script runs it holds only the title, so the title moves up when
the board and controls arrive. That one shift costs the point in Performance and the three in
Agentic Browsing. GitHub Pages has no preview deploys, so there is no Lighthouse CI; the audit is
repeated by hand before a release.

## What I learned

<!-- A draft from what the repository shows, for the owner to rewrite in their own words. -->

- **A rule is only as good as its proof.** The 2022 solvability check was right, yet the game
  dealt unsolvable boards. Comparing the rule with a breadth-first search on every board up to
  3×3 turned "it seems to work" into a proof. The same kind of test guards the solver's
  estimate, where a common mistake in linear conflict would otherwise go unnoticed.
- **Measure before optimizing.** Pattern databases were chosen on measured numbers, a prototype
  first, and the search without them shipped first, so the benchmark shows the real before and
  after.
- **The details live in the browser.** WebKit refuses to keep a `Blob` in IndexedDB when it
  stores nothing on disk, as in Safari's private windows, and a server's `Vary: Origin` header made
  the offline cache miss. End-to-end tests in three browsers found both.
- **Small, reviewed steps.** Each change was an issue, a branch and a pull request with CI, and
  each choice an ADR, from the first test to the offline release.

## Run it locally

Needs Node (version in `.nvmrc`) and pnpm.

```sh
pnpm install
pnpm dev      # http://localhost:5173/puzzle-game/
pnpm test     # unit, property and exhaustive tests
pnpm e2e      # Playwright in Chrome, WebKit and a phone, against the production build
pnpm demo     # record the GIF above again (needs ffmpeg)
```

### On a game portal

A game portal such as CrazyGames takes the game as a zip of static files. `pnpm build:portal`
builds it with relative paths into `dist/portal`; zip that folder's contents, so that `index.html`
is at the root of the archive:

```sh
pnpm build:portal
cd dist/portal && zip -r ../portal.zip .                                         # macOS, Linux
Compress-Archive -Path dist/portal/* -DestinationPath dist/portal.zip            # Windows
```

Inside another site's frame the game leaves out Share and the offline worker
([ADR-0010](docs/adr/0010-game-portal-frame.md)).

[CONTRIBUTING.md](CONTRIBUTING.md) has the branch and commit rules, and
[docs/adr](docs/adr/README.md) the decisions behind the design.

## License

[MIT](LICENSE) © Nazima Jumaniyazova
