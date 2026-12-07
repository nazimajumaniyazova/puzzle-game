import type { GameState } from './game';

/**
 * The best result on one board size. Time and moves are kept apart: each may come from a different
 * win.
 */
export interface Best {
  readonly timeMs: number;
  readonly moves: number;
}

/** Personal bests by board size, keyed like `4x4`. */
export type Records = Readonly<Partial<Record<string, Best>>>;

/** What a finished game did to the records, for the win dialog. */
export interface WinResult {
  readonly records: Records;
  /** False for games that cannot set a record; then `records` is returned unchanged. */
  readonly counted: boolean;
  /** The best on this size after the game, if any. */
  readonly best: Best | undefined;
  readonly newTime: boolean;
  readonly newMoves: boolean;
}

/** Records in plain JSON, version 1. */
interface RecordsSave {
  readonly version: 1;
  readonly bests: Records;
}

const sizeKey = (game: GameState): string =>
  `${String(game.board.rows)}x${String(game.board.cols)}`;

/**
 * Adds a finished game to the records. Only a solved game without hints counts, and not a shared
 * puzzle: anyone can make a link to a board one move from solved. An equal result is not new.
 */
export function recordWin(records: Records, game: GameState): WinResult {
  const key = sizeKey(game);
  const previous = records[key];
  const counted = game.status === 'solved' && !game.assisted && game.mode !== 'shared';
  if (!counted) return { records, counted, best: previous, newTime: false, newMoves: false };

  const newTime = previous === undefined || game.accumulatedMs < previous.timeMs;
  const newMoves = previous === undefined || game.moves < previous.moves;
  const best: Best = {
    timeMs: newTime ? game.accumulatedMs : previous.timeMs,
    moves: newMoves ? game.moves : previous.moves,
  };
  return { records: { ...records, [key]: best }, counted, best, newTime, newMoves };
}

/** Turns records into JSON-safe data to store. */
export function recordsToSave(records: Records): RecordsSave {
  return { version: 1, bests: records };
}

const SIZE_KEY = /^[2-8]x[2-8]$/;

const isBest = (value: unknown): value is Best => {
  if (typeof value !== 'object' || value === null) return false;
  // Any object may be read field by field as unknown; both fields are checked before use.
  const { timeMs, moves } = value as Partial<Record<keyof Best, unknown>>;
  return (
    typeof timeMs === 'number' &&
    Number.isFinite(timeMs) &&
    timeMs >= 0 &&
    typeof moves === 'number' &&
    Number.isSafeInteger(moves) &&
    moves >= 0
  );
};

/**
 * Restores records from stored data, or returns `undefined` if anything in it is wrong. Like
 * `fromSave`, this is a guard against whatever storage holds, and it never throws.
 */
export function recordsFromSave(value: unknown): Records | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  // Read field by field as unknown, as above.
  const { version, bests } = value as Partial<Record<keyof RecordsSave, unknown>>;
  if (version !== 1 || typeof bests !== 'object' || bests === null || Array.isArray(bests)) {
    return undefined;
  }
  const entries = Object.entries(bests);
  const valid = entries.every(([key, best]) => SIZE_KEY.test(key) && isBest(best));
  return valid ? Object.fromEntries(entries) : undefined;
}
