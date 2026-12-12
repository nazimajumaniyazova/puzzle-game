// Benchmarks for docs/performance.md: `pnpm bench`. The search without tables takes minutes on
// the hardest boards, so it runs only on request: `BENCH_NO_TABLES=1 pnpm bench`.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { build } from 'vite';
import { afterAll, test } from 'vitest';

import { distances, tilesOf } from '../../test/distances';
import type { PuzzleState } from '../core/index';
import { createRng, createShuffled } from '../core/index';
import type * as Constructive from './constructive';
import type * as Ida from './ida';
import type * as Patterns from './patterns';

const outDir = await mkdtemp(join(tmpdir(), 'solver-bench-'));
afterAll(() => rm(outDir, { recursive: true }));

/**
 * The timed code is the solver as Vite bundles it for the page. Vitest's module runner reads every
 * import through a getter, also between bundled files, which made the 4×4 searches two to three
 * times slower than in the built game. So each module is bundled on its own into one file, with
 * no imports left inside: the only getter is the call from here.
 */
async function bundled(name: string): Promise<unknown> {
  await build({
    configFile: false,
    logLevel: 'warn',
    publicDir: false,
    build: {
      outDir: join(outDir, name),
      emptyOutDir: true,
      lib: { entry: { [name]: `src/solver/${name}.ts` }, formats: ['es'] },
    },
  });
  return import(pathToFileURL(join(outDir, name, `${name}.js`)).href);
}
// Each bundle is built from the file whose types it takes.
const { solveConstructive } = (await bundled('constructive')) as typeof Constructive;
const { solveOptimal } = (await bundled('ida')) as typeof Ida;
const { buildPatternDatabase, FOUR_BY_FOUR_GROUPS } = (await bundled(
  'patterns',
)) as typeof Patterns;

/** The benchmark set of ADR-0004: seeds `bench-4x4-01` to `bench-4x4-25`. */
const SEEDS = Array.from({ length: 25 }, (_, i) => String(i + 1).padStart(2, '0'));
const benchmark = (n: string): PuzzleState => createShuffled(4, 4, createRng(`bench-4x4-${n}`));

/** Runs each task a fixed number of times instead of for a fixed time: some take seconds. */
const times = (iterations: number, warmupIterations = 0) =>
  ({ iterations, time: 0, warmupIterations, warmupTime: 0 }) as const;

/** Without tables, a search stops after this long and the board counts as "> 60 s". */
const NO_TABLES_LIMIT_MS = 60_000;

const MINUTE = 60_000;

test('pattern databases, 4×4', { timeout: 5 * MINUTE }, async ({ bench }) => {
  await bench('build the three tables', () => {
    buildPatternDatabase(4, 4, FOUR_BY_FOUR_GROUPS);
  }).run(times(3));
});

test('IDA* with pattern databases, 4×4', { timeout: 10 * MINUTE }, async ({ bench }) => {
  const db = buildPatternDatabase(4, 4, FOUR_BY_FOUR_GROUPS);
  const tasks = SEEDS.map((n) => {
    const start = benchmark(n);
    return bench(`bench-4x4-${n}`, () => {
      solveOptimal(start, { patterns: db });
    });
  });
  await bench.compare(...tasks, times(3, 1));
});

test.runIf(process.env['BENCH_NO_TABLES'] === '1')(
  'IDA* with linear conflict alone, 4×4',
  { timeout: 30 * MINUTE },
  async ({ bench }) => {
    const tasks = SEEDS.map((n) => {
      const start = benchmark(n);
      return bench(`bench-4x4-${n}`, () => {
        const deadline = performance.now() + NO_TABLES_LIMIT_MS;
        solveOptimal(start, { shouldStop: () => performance.now() > deadline });
      });
    });
    await bench.compare(...tasks, times(1));
  },
);

test('IDA* on the two hardest 3×3 boards (31 moves)', { timeout: MINUTE }, async ({ bench }) => {
  const hardest = [...distances(3, 3)].filter(([, distance]) => distance === 31);
  const tasks = hardest.map(([key]) => {
    const start: PuzzleState = { rows: 3, cols: 3, tiles: tilesOf(key, 9) };
    return bench(start.tiles.join(' '), () => {
      solveOptimal(start);
    });
  });
  await bench.compare(...tasks, times(20, 2));
});

// Ten dealt boards per size, taken in turn: the mean is a typical board, the max the slowest.
test('constructive solver', { timeout: 5 * MINUTE }, async ({ bench }) => {
  const tasks = [4, 5, 6, 7, 8].map((size) => {
    const boards = Array.from({ length: 10 }, (_, i) =>
      createShuffled(size, size, createRng(`constructive-bench-${String(size)}-${String(i)}`)),
    );
    let next = 0;
    return bench(`${String(size)}×${String(size)}`, () => {
      const board = boards[next++ % boards.length];
      if (board !== undefined) solveConstructive(board);
    });
  });
  await bench.compare(...tasks, times(50, 10));
});
