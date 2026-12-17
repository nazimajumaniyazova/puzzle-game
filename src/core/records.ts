import type { GameMode, GameState } from './game';

/**
 * Results on one board size in one mode. The best time and the fewest moves are kept apart: each
 * may come from a different win.
 */
interface Stats {
  readonly timeMs: number;
  readonly moves: number;
  /** Games solved without help. */
  readonly solved: number;
}

/** The modes that keep records: a shared puzzle never does, because anyone can make one easy. */
type RecordMode = Exclude<GameMode, 'shared'>;

/** Stats by size, keyed like `4x4`. */
type StatsBySize = Readonly<Partial<Record<string, Stats>>>;

/** Personal records by mode, then by board size. */
export type Records = Readonly<Partial<Record<RecordMode, StatsBySize>>>;

/** What a finished game did to the records, for the win dialog. */
export interface WinResult {
  readonly records: Records;
  /** False for games that cannot set a record; then `records` is returned unchanged. */
  readonly counted: boolean;
  /** The stats on this size and mode after the game, if any. */
  readonly best: Stats | undefined;
  readonly newTime: boolean;
  readonly newMoves: boolean;
}

/** Records in plain JSON, version 2. */
interface RecordsSave {
  readonly version: 2;
  readonly records: Records;
}

const RECORD_MODES: readonly RecordMode[] = ['classic', 'daily'];

const recordMode = (mode: GameMode): RecordMode | undefined =>
  RECORD_MODES.find((known) => known === mode);

const sizeKey = (game: GameState): string =>
  `${String(game.board.rows)}x${String(game.board.cols)}`;

/**
 * Adds a finished game to the records. Only a solved game without hints counts, and not a shared
 * puzzle: anyone can make a link to a board one move from solved. An equal result is not new.
 */
export function recordWin(records: Records, game: GameState): WinResult {
  const key = sizeKey(game);
  const mode = recordMode(game.mode);
  const previous = mode === undefined ? undefined : records[mode]?.[key];
  if (mode === undefined || game.status !== 'solved' || game.assisted) {
    return { records, counted: false, best: previous, newTime: false, newMoves: false };
  }

  const newTime = previous === undefined || game.accumulatedMs < previous.timeMs;
  const newMoves = previous === undefined || game.moves < previous.moves;
  const best: Stats = {
    timeMs: newTime ? game.accumulatedMs : previous.timeMs,
    moves: newMoves ? game.moves : previous.moves,
    solved: (previous?.solved ?? 0) + 1,
  };
  return {
    records: { ...records, [mode]: { ...records[mode], [key]: best } },
    counted: true,
    best,
    newTime,
    newMoves,
  };
}

/** The fewest moves on the game's mode and size; none for a shared puzzle, which keeps no records. */
export function bestMoves(records: Records, game: GameState): number | undefined {
  const mode = recordMode(game.mode);
  return mode === undefined ? undefined : records[mode]?.[sizeKey(game)]?.moves;
}

/** Turns records into JSON-safe data to store. */
export function recordsToSave(records: Records): RecordsSave {
  return { version: 2, records };
}

const SIZE_KEY = /^[2-8]x[2-8]$/;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isDuration = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

const isCount = (value: unknown, min: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min;

/** Reads stats by size with `read`, or returns `undefined` if any entry is wrong. */
function readSizes(
  value: unknown,
  read: (stats: Readonly<Record<string, unknown>>) => Stats | undefined,
): StatsBySize | undefined {
  if (!isRecord(value)) return undefined;
  const entries: [string, Stats][] = [];
  for (const [key, stats] of Object.entries(value)) {
    const valid = SIZE_KEY.test(key) && isRecord(stats) ? read(stats) : undefined;
    if (valid === undefined) return undefined;
    entries.push([key, valid]);
  }
  return Object.fromEntries(entries);
}

const readStats = ({ timeMs, moves, solved }: Readonly<Record<string, unknown>>) =>
  isDuration(timeMs) && isCount(moves, 0) && isCount(solved, 1)
    ? { timeMs, moves, solved }
    : undefined;

// Version 1 kept bests by size for classic games and did not count games; each best means at
// least one win.
const readBestV1 = ({ timeMs, moves }: Readonly<Record<string, unknown>>) =>
  isDuration(timeMs) && isCount(moves, 0) ? { timeMs, moves, solved: 1 } : undefined;

/**
 * Restores records from stored data, version 2 or 1, or returns `undefined` if anything in it is
 * wrong. Like `fromSave`, this is a guard against whatever storage holds, and it never throws.
 */
export function recordsFromSave(value: unknown): Records | undefined {
  if (!isRecord(value)) return undefined;
  if (value['version'] === 1) {
    const classic = readSizes(value['bests'], readBestV1);
    return classic === undefined ? undefined : { classic };
  }
  const records = value['records'];
  if (value['version'] !== 2 || !isRecord(records)) return undefined;
  const modes: [RecordMode, StatsBySize][] = [];
  for (const [name, sizes] of Object.entries(records)) {
    const mode = RECORD_MODES.find((known) => known === name);
    const stats = mode === undefined ? undefined : readSizes(sizes, readStats);
    if (mode === undefined || stats === undefined) return undefined;
    modes.push([mode, stats]);
  }
  return Object.fromEntries(modes);
}
