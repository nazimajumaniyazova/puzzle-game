# 0002. Board generation

- Status: Accepted
- Date: 2026-12-01
- Issue: #11

## Context

The 2022 game shuffled the tiles at random. About half of those boards cannot be solved, and the
game asked the player to press New Game (known problem 1). The blank also never landed in the
first cell (problem 5).

The 2022 version already had the right test for solvability. Count the inversions, and for an
even width also take the row of the blank. That algorithm is the author's main idea and moves
into the core as `isSolvable`, generalized to `rows × cols` and proven exhaustively (#13). This
ADR is only about _producing_ boards. The goals:

- only solvable boards, never the solved one;
- no bias toward easy or hard positions, so a "random 4×4" means the same for every player;
- deterministic from a seed (`createShuffled(rows, cols, rng)`), for the daily puzzle and shared
  links in stage 5;
- cheap for any size up to 8×8 (64 cells).

## Options

### A. Uniform permutation, then fix the parity

Shuffle all cells with Fisher–Yates. If the result is unsolvable, swap tiles 1 and 2 wherever
they are.

- Pros: every solvable board has exactly the same probability. Swapping two fixed tiles is a
  one-to-one map between unsolvable and solvable boards, so each solvable board is reached from
  itself and from exactly one unsolvable board. O(n) and a fixed number of random draws per
  board. It also puts the 2022 algorithm to work: the swap is the parity rule in action.
- Cons: why it is uniform is not obvious and needs the argument above, stated in a comment and
  checked by a test.

### B. Random walk from the solved board

Make `k` random legal moves from the solved board.

- Pros: always solvable by construction; trivial to explain.
- Cons: biased. A short walk stays close to the start. And each move changes the checkerboard
  color of the blank's cell, so a walk of exactly `k` moves reaches only the half of all
  solvable boards whose blank parity matches `k`. Getting close to uniform needs a long walk:
  thousands of moves on 8×8.

### C. Rejection sampling

Shuffle with Fisher–Yates; if the board is unsolvable, shuffle again.

- Pros: uniform and obviously correct; it reuses `isSolvable` with no extra idea.
- Cons: the number of attempts is random (2 on average, no upper bound). The number of random
  draws per board varies, which makes seeds harder to reason about. It is what the 2022 game did,
  with the player as the loop.

### For all options: skip boards that are too easy

Reject the solved board and boards whose Manhattan distance is below a threshold from config,
then draw again. A uniform board is rarely easy. For 3×3, a full search shows that 0.39% of
solvable boards are solved in ≤ 10 moves, and 3.2% have Manhattan distance ≤ 8. For 4×4 and
larger the threshold practically never triggers. Rejection keeps the distribution uniform over
the boards that remain.

## Recommendation

**A.** It gives exactly what B lacks (uniform boards) and what C lacks (a fixed amount of work and
randomness), and it rests on the solvability rule from 2022. Property tests check it: every board
from `createShuffled` is valid, solvable and not solved for any size and seed. A full search over all
permutations up to 3×3 checks the uniformity argument itself: the parity fix maps exactly two
permutations onto each solvable board.

## Decision

Option A, chosen by the owner on 2026-12-01, following the recommendation.

## Consequences

- `src/core/rng.ts`: a seeded PRNG without dependencies. `src/core/shuffle.ts`:
  Fisher–Yates over that `Rng`, then the parity fix (swap tiles 1 and 2), then rejection of the
  solved board and of boards below a `minManhattan` threshold per size.
- Tests: property tests (valid, solvable, not solved, deterministic for a seed, the blank reaches
  every cell) and a full search up to 3×3 showing that the fix maps exactly two permutations onto
  each solvable board.
- The board for a given seed depends on this exact algorithm. Changing it later changes every
  seeded board, such as the daily puzzle in stage 5, so such a change needs a new ADR. Shared
  links are not affected, because they encode the board itself.
