# 0004. Solver strategy

- Status: Accepted
- Date: 2026-12-10
- Issue: #84

## Context

Stage 4 adds a solver for three features: a hint (the next tile to move), "you solved it in
87 moves, the optimum is 52" in the win dialog, and a replay of the optimal solution. The solver
lives in `src/solver` as pure code and runs in a Web Worker, so a long search never blocks the
page. What it has to deliver:

- **Hints from any position**, in about a second. A hint is a new search from the current board,
  because the player rarely follows the previous path.
- **The optimum for the starting board**, computed in the background while the player plays.
- **Every size the UI offers, 3×3 to 8×8.** Optimal search is only realistic for 3×3 and 4×4.
  On 5×5 even good heuristics leave a search far too large for a browser.
- **No new dependency.** Everything here is a few hundred lines of our own code.

How hard 4×4 is decides most of this ADR, so before writing it I measured. A throwaway prototype
in plain JavaScript (Node 24, one search per thread on a desktop machine) solved 25 fixed boards.
The boards come from our own generator, `createShuffled(4, 4, createRng('bench-4x4-01'))` through
`'bench-4x4-25'`, so they are typical uniform boards, not hand-picked hard ones. The prototype
gives 57 moves on Korf's first benchmark board, which is its known optimum. Optimal solutions on
our set range from 45 to 67 moves, 54 on average. The full table is at the end of this ADR. Phones
are slower than this machine, roughly by a factor of 3 to 5; #90 will measure the real
implementation.

## Options

All three options use the same **constructive solver** for 5×5 to 8×8. It places the top row,
then the left column, which reduces n×n to (n−1)×(n−1), and solves the last 3×3 optimally. It is
instant on every size, but its solutions are longer than optimal, so its hints are labeled
"strategy move", not "optimal move". 3×3 is solved optimally in every option: it has at most 31
moves and 181,440 boards, a small search for IDA*.

### A. IDA* with Manhattan distance and linear conflict, with a time budget

IDA* is depth-first search with an increasing cost bound. It is optimal when the heuristic never
overestimates. Manhattan distance plus linear conflict is the standard admissible pair. When a
4×4 search runs out of its budget, the hint falls back to the constructive solver.

- Pros: the smallest code, about 150 lines for the search and the heuristics. No memory beyond
  the board.
- Cons: on 4×4 it often does not finish in time. The median board took **4.8 s**, 10 of 25 took
  over 15 s, one of them did not finish in 60 s. With a 2-second budget only **8 of 25** starting
  boards would get an optimum on this machine, fewer on a phone. Most 4×4 games would show
  "strategy move" hints and no optimum in the win dialog, even though 4×4 is the size people play
  most.

### B. Option A plus additive pattern databases for 4×4

Split the 15 tiles into three groups of five. For each group, a breadth-first search from the
solved board records how many moves of that group's tiles are needed from every placement of
those tiles. Moves of other tiles are not counted, so the three numbers can be added and the sum
is still admissible (Korf & Felner, 2002). The three tables hold 524,160 entries each, one byte
per entry, about 1.5 MB in all. The worker builds them the first time a 4×4 game starts. Until
the tables are ready, 4×4 uses option A's search.

- Pros: on the same 25 boards every optimum was found, with a median of **0.15 s** and a worst
  case of **1.7 s** (the 67-move board that option A did not finish in 60 s). 20 of 25 finished
  in under 0.5 s. The search visits 10.6 times fewer nodes in total. Each node is also cheaper,
  because a table lookup replaces recomputing linear conflict.
- Cons: about 150 more lines (indexing placements, building the tables). The build took 3.5 s
  here, perhaps 10–20 s on a phone; it runs in the worker, so the page stays responsive, but the
  first hints of the first 4×4 game may fall back to A. About 1.5 MB of memory while the worker
  lives. Shipping the tables as a file would skip the build, but it adds a 1.5 MB download that
  must be fetched and can fail, so B builds them.

### C. Constructive solver everywhere, IDA* only for 3×3

- Pros: the least code and no time budgets to tune. Hints are instant on every size.
- Cons: no optimum for 4×4 and larger. "Compare with the optimum" and "show the optimal solution"
  would exist only for 3×3, which drops most of what v2.1.0 promises.

## Recommendation

**B.** The measurement shows that A gives an optimum for only about a third of 4×4 games, and C
gives none. B makes the optimum the normal case for 4×4 at a cost of about 150 lines, a one-time
build in the worker and 1.5 MB of memory. A is a step on the way to B, not an alternative: B
starts with A's search and adds the tables. So the implementation can land A first and B second,
and `docs/performance.md` (#90) records the real "before and after" numbers.

## Decision

Option B, chosen by the owner on 2026-12-10, following the recommendation.

## Consequences

- `src/solver`: heuristics, IDA* on typed arrays, pattern databases for 4×4, and the
  constructive solver; all pure, test-first (#85, #89).
- `src/solver/worker.ts` builds the tables lazily on the first 4×4 game and keeps them while
  the page is open (#86). Hints report "optimal move" or "strategy move" depending on which
  solver answered (#87).
- Option A's search lands first and the tables second, so `docs/performance.md` can show the
  real numbers before and after the tables (#90).
- The 25 seeds stay in the repository as the benchmark set for `vitest bench` (#90).
- A phone may take 10–20 s to build the tables. Until they are ready, the first hints of the
  first 4×4 game come from option A's search or from the constructive solver. If that delay
  turns out to matter on real phones, shipping prebuilt tables needs a new ADR.
- Implementation note (#85): each table is indexed by the cells of its five tiles as they are,
  16⁵ = 1,048,576 entries, so the three take 3 MB instead of the 1.5 MB above. A move then
  updates the index with one addition; with the compact index the search on board 06 took about
  twice as long. Building the tables needs up to 45 MB while it runs, freed afterwards.

## Appendix: measurements

Prototype, plain JavaScript on Node 24, a desktop machine, one board per thread with 12 threads at
once, a 60 s limit for option A. Seeds are `bench-4x4-NN`. Optimal lengths agree between the two
searches on every board both finished.

| Seed | Optimal moves | A: nodes      | A: time |   B: nodes | B: time |
| ---- | ------------: | ------------- | ------: | ---------: | ------: |
| 01   |            59 | 60,592,583    |  29.6 s |  2,340,396 |  297 ms |
| 02   |            58 | 1,007,895     |  682 ms |    169,056 |   60 ms |
| 03   |            47 | 308,137       |  270 ms |     11,208 |    9 ms |
| 04   |            52 | 6,124,041     |   4.0 s |    512,822 |   81 ms |
| 05   |            46 | 159,761       |  185 ms |      6,426 |    6 ms |
| 06   |            67 | > 216,989,696 |  > 60 s | 23,158,900 |   1.7 s |
| 07   |            59 | 81,534,566    |  34.9 s |  2,910,357 |  366 ms |
| 08   |            56 | 43,153,768    |  26.1 s |  4,335,983 |  525 ms |
| 09   |            61 | 32,641,824    |  24.7 s |  1,545,591 |  212 ms |
| 10   |            46 | 1,114,488     |  863 ms |    594,426 |   95 ms |
| 11   |            48 | 1,831,520     |   1.3 s |     66,833 |   19 ms |
| 12   |            56 | 31,400,781    |  20.3 s |  5,518,270 |  622 ms |
| 13   |            48 | 314,948       |  253 ms |      9,444 |    5 ms |
| 14   |            57 | 7,908,108     |   4.6 s |    793,367 |  111 ms |
| 15   |            60 | 13,200,228    |   7.7 s |  1,183,556 |  152 ms |
| 16   |            58 | 41,242,682    |  25.3 s |  4,575,803 |  514 ms |
| 17   |            56 | 33,376,815    |  22.4 s |  4,855,757 |  519 ms |
| 18   |            50 | 235,853       |  178 ms |     31,435 |   11 ms |
| 19   |            50 | 3,760,058     |   2.5 s |    284,647 |   47 ms |
| 20   |            53 | 25,460,440    |  18.7 s |  2,617,087 |  321 ms |
| 21   |            50 | 13,286,748    |  11.5 s |  1,836,631 |  222 ms |
| 22   |            59 | 32,272,625    |  20.4 s |  2,046,242 |  241 ms |
| 23   |            45 | 241,579       |  232 ms |     65,166 |   13 ms |
| 24   |            56 | 3,318,649     |   3.0 s |    739,029 |   96 ms |
| 25   |            52 | 5,508,906     |   4.8 s |  1,627,811 |  181 ms |
