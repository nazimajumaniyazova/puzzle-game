# Sliding Puzzle

A sliding puzzle from 3×3 to 8×8 that only deals boards you can solve.

**[Play](https://nazimajumaniyazova.github.io/puzzle-game/)**

<!-- GIF of a game: a few moves, undo and the win dialog. -->

## What's new in 2.0

Version 1 was my RS School "Gem Puzzle" from 2022 (the `v1.0.0` tag). Version 2 rewrites it with
a pure TypeScript core, tests and the twelve problems of the old code fixed, each with a
regression test.

- **Only solvable boards.** The 2022 game dealt an unsolvable board about half the time and asked
  you to press New Game.
- **Every way to play.** Click a tile (a whole row or column slides up to the blank), use the arrow
  keys or WASD, or swipe. Undo with Ctrl+Z, redo with Ctrl+Shift+Z or Ctrl+Y.
- **Nothing gets lost.** The game saves itself after every move, keeps going after a reload and
  keeps your best time and moves for each board size. Pause stops the clock.
- **Smooth and quiet when you want.** Tiles slide, except when the system asks for reduced motion.
  A soft click on every move, made in code, which a button turns off.
- **Light and dark themes** that follow the system or your choice.
- **Accessible.** Every tile is a button named by its number and place, the keyboard reaches
  everything, and a screen reader hears each move and the win. axe checks every screen in CI.

## How solvability is proven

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

## Lighthouse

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

## Run it locally

Needs Node (version in `.nvmrc`) and pnpm.

```sh
pnpm install
pnpm dev      # http://localhost:5173/puzzle-game/
pnpm test     # unit, property and exhaustive tests
pnpm e2e      # Playwright in Chrome, WebKit and a phone, against the production build
```

[CONTRIBUTING.md](CONTRIBUTING.md) has the branch and commit rules, and
[docs/adr](docs/adr/README.md) the decisions behind the design.

## License

[MIT](LICENSE) © Nazima Jumaniyazova
