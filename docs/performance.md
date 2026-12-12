# Solver performance

How fast the solver is, measured on the benchmark set of [ADR-0004](adr/0004-solver-strategy.md),
and what the numbers mean for hints and the optimum in the game.

## Summary

- **Pattern databases make 4×4 practical.** With the tables, the median board of the 25 takes
  **125 ms** and the slowest **2.5 s**. Without them, the median is **4.0 s** and the slowest
  does not finish in a minute. Over the whole set the tables are **more than 40 times** faster.
- **A hint has a second.** With the tables, 24 of 25 boards are solved optimally within that
  second on the machine below; without them, 7.
- **Building the tables takes 4.4 s**, in the worker. Until they are ready, 4×4 hints use the
  search without tables or the constructive solver.
- **3×3 and the constructive solver are far inside their budgets:** under 5 ms for the hardest
  3×3 boards, under 85 ms for the slowest of ten 8×8 boards.
- **The page stays responsive.** No main-thread task over 50 ms while hints were computed.

## How it was measured

`pnpm bench` runs [`src/solver/solver.bench.ts`](../src/solver/solver.bench.ts) with
`vitest bench`. The search without tables takes about ten minutes, so it runs only with
`BENCH_NO_TABLES=1 pnpm bench`.

- **Machine:** Intel Core i9-12900H, 16 GB, Windows 11, Node 24.14. Phones are roughly 3 to 5
  times slower (ADR-0004).
- **Boards:** `createShuffled(4, 4, createRng('bench-4x4-NN'))` for `NN` from 01 to 25, the set
  from ADR-0004. Their optimal lengths are in the ADR's appendix; the solver agrees on all 25.
- **Runs:** with the tables, the mean of 3 runs after a warm-up run; without them, one run with a
  60-second limit.
- **The code that is timed is bundled by Vite, as in the game.** Imported from source, Vitest's
  module runner reads every import through a getter. The search calls its estimate on every node,
  across modules, and the 4×4 searches came out two to three times slower than in the built game.
  So the benchmark bundles each solver module into a single file first.

## 4×4: the search with and without pattern databases

| Seed | Optimal moves | Without tables | With tables | Faster |
| ---- | ------------: | -------------: | ----------: | -----: |
| 01   |            59 |         33.3 s |      259 ms |   129× |
| 02   |            58 |         560 ms |       18 ms |    31× |
| 03   |            47 |         170 ms |      1.2 ms |   143× |
| 04   |            52 |          3.4 s |       58 ms |    58× |
| 05   |            46 |          85 ms |      0.7 ms |   119× |
| 06   |            67 |         > 60 s |       2.5 s |  > 24× |
| 07   |            59 |         41.8 s |      315 ms |   133× |
| 08   |            56 |         19.0 s |      471 ms |    40× |
| 09   |            61 |         12.5 s |      170 ms |    74× |
| 10   |            46 |         592 ms |       66 ms |     9× |
| 11   |            48 |          1.0 s |      7.5 ms |   133× |
| 12   |            56 |         15.7 s |      645 ms |    24× |
| 13   |            48 |         204 ms |      1.1 ms |   178× |
| 14   |            57 |          4.0 s |       85 ms |    47× |
| 15   |            60 |          6.6 s |      125 ms |    53× |
| 16   |            58 |         21.3 s |      513 ms |    41× |
| 17   |            56 |         17.5 s |      517 ms |    34× |
| 18   |            50 |         125 ms |      3.8 ms |    33× |
| 19   |            50 |          2.0 s |       30 ms |    67× |
| 20   |            53 |         14.0 s |      293 ms |    48× |
| 21   |            50 |          7.7 s |      201 ms |    38× |
| 22   |            59 |         16.8 s |      218 ms |    77× |
| 23   |            45 |         126 ms |      7.3 ms |    17× |
| 24   |            56 |          1.7 s |       77 ms |    22× |
| 25   |            52 |          3.0 s |      187 ms |    16× |

|                    | Without tables | With tables |
| ------------------ | -------------: | ----------: |
| Median             |          4.0 s |      125 ms |
| Slowest            |         > 60 s |       2.5 s |
| Within 1 s         |        7 of 25 |    24 of 25 |
| Over 15 s          |        8 of 25 |     0 of 25 |
| All 25, one by one |        > 283 s |       6.8 s |

Building the three tables takes **4.4 s** (mean of 3 runs). The prototype in ADR-0004 gave a
median of 0.15 s and a slowest board of 1.7 s with the tables, so the real implementation is
close to what the decision was based on.

### What this means in the game

- **Hints** search for up to 1 s (`HINT_BUDGET_MS`), then the constructive solver answers with a
  "strategy move". On this machine nearly every 4×4 hint is optimal once the tables are built. On
  a phone 3 to 5 times slower, 15 to 20 of the 25 boards would still fit in the second.
- **The optimum for the starting board** has 10 s (`OPTIMUM_BUDGET_MS`), so on this machine it is
  found for every board of the set. On a phone, board 06 would be at the edge of that budget.
- **The tables** take 4.4 s here, so perhaps 15 to 20 s on a phone. ADR-0004 accepted this: the
  build runs in the worker, and a request that needs the optimum waits for the tables.

## 3×3: the two hardest boards

Both 31-move boards, the hardest 3×3 boards there are, without tables: **2.7 ms** and **4.1 ms**
(mean of 20 runs). A 3×3 hint is always optimal.

## The constructive solver, 4×4 to 8×8

Ten dealt boards per size, each solved five times.

| Size | Mean    | Slowest |
| ---- | ------- | ------- |
| 4×4  | 0.9 ms  | 1.7 ms  |
| 5×5  | 3.0 ms  | 7.0 ms  |
| 6×6  | 10.1 ms | 15.2 ms |
| 7×7  | 23.0 ms | 33.5 ms |
| 8×8  | 47.5 ms | 82.1 ms |

Even the slowest 8×8 board leaves most of a hint's second unused.

## The main thread during hints

The solver runs in a Web Worker, so a long search should never block the page. To check this,
the production build (`pnpm build && pnpm preview`) was opened in Chrome 158 on the same machine,
with a `PerformanceObserver` for `longtask` entries (tasks over 50 ms, the ones the Performance
panel marks in red) recording from page load. In one 4×4 game:

- 15 hints while the worker built the tables and after, both "strategy" and "optimal" answers;
- "Solve for me" with its animation, then the win dialog with the optimum.

**No long task was recorded**, at page load or later.
