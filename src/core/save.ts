import { decodePuzzle, encodePuzzle } from './codec';
import type { GameMode, GameState } from './game';
import { gameReducer } from './game';
import { createSolved } from './puzzle';
import type { PuzzleState } from './types';

/**
 * A saved game as plain JSON, version 1. Boards are stored as `encodePuzzle` text, which keeps a
 * long undo history small. A running game is saved as paused: nobody plays while the page is
 * closed, so the clock must not run until the player is back. It comes back ready, so the clock
 * starts again with the player's next move.
 */
interface SaveData {
  readonly version: 1;
  readonly mode: GameMode;
  /** Only in a daily game, which always has one. */
  readonly day?: string;
  /** Never 'playing' when written by `toSave`; `fromSave` rejects it. */
  readonly status: GameState['status'];
  readonly start: string;
  readonly board: string;
  readonly past: readonly string[];
  readonly future: readonly string[];
  readonly moves: number;
  readonly accumulatedMs: number;
  readonly hints: number;
  readonly assisted: boolean;
}

export type LoadResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false };

const MODES: ReadonlySet<unknown> = new Set<GameMode>(['classic', 'daily', 'shared']);
const SAVED_STATUSES: ReadonlySet<unknown> = new Set(['ready', 'paused', 'solved']);

const isMode = (value: unknown): value is GameMode => MODES.has(value);

const isSavedStatus = (value: unknown): value is 'ready' | 'paused' | 'solved' =>
  SAVED_STATUSES.has(value);

const isDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

const isDuration = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** Turns a game into JSON-safe data to store; a playing game is paused at `now` first. */
export function toSave(game: GameState, now: number): SaveData {
  const state = gameReducer(game, { type: 'pause', now });
  return {
    version: 1,
    mode: state.mode,
    ...(state.day === undefined ? {} : { day: state.day }),
    status: state.status,
    start: encodePuzzle(state.start),
    board: encodePuzzle(state.board),
    past: state.past.map(encodePuzzle),
    future: state.future.map(encodePuzzle),
    moves: state.moves,
    accumulatedMs: state.accumulatedMs,
    hints: state.hints,
    assisted: state.assisted,
  };
}

/** A playable board, of the same size as `size` if given; otherwise `undefined`. */
function readBoard(text: unknown, size?: PuzzleState): PuzzleState | undefined {
  if (typeof text !== 'string') return undefined;
  const result = decodePuzzle(text);
  if (!result.ok) return undefined;
  const { rows, cols } = result.state;
  const sameSize = size === undefined || (rows === size.rows && cols === size.cols);
  return sameSize ? result.state : undefined;
}

/** Playable boards of the given size, or `undefined` if any entry is not one. */
function readBoards(value: unknown, size: PuzzleState): PuzzleState[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const list: readonly unknown[] = value;
  const boards = list.map((text) => readBoard(text, size));
  return boards.every((board): board is PuzzleState => board !== undefined) ? boards : undefined;
}

/**
 * Restores a game from stored data. Storage can hold anything (an old version, a manual edit, a
 * half-written value), so this is a guard: it checks every field and returns `{ ok: false }`
 * rather than throwing; the app then starts a new game. Only a playable game is ever returned.
 */
export function fromSave(value: unknown): LoadResult {
  const failed: LoadResult = { ok: false };
  if (typeof value !== 'object' || value === null) return failed;
  // Any object may be read field by field as unknown; every field is checked below before use.
  const save = value as Partial<Record<keyof SaveData, unknown>>;
  const { mode, status, moves, accumulatedMs, hints, assisted } = save;
  if (save.version !== 1 || !isMode(mode) || !isSavedStatus(status)) return failed;
  if (!isCount(moves) || !isDuration(accumulatedMs) || !isCount(hints)) return failed;
  if (typeof assisted !== 'boolean') return failed;
  // A daily game names its day in the result; no other game has one.
  const { day } = save;
  if (mode === 'daily' ? !isDay(day) : day !== undefined) return failed;

  const start = readBoard(save.start);
  if (start === undefined) return failed;
  const past = readBoards(save.past, start);
  const future = readBoards(save.future, start);
  // A won game ends on the solved board, which decodePuzzle rightly refuses for links.
  const solved = createSolved(start.rows, start.cols);
  const finalBoard = save.board === encodePuzzle(solved) ? solved : undefined;
  const board = status === 'solved' ? finalBoard : readBoard(save.board, start);
  if (past === undefined || future === undefined || board === undefined) return failed;

  const fields = { mode, start, board, past, future, moves, accumulatedMs, hints, assisted };
  // A paused game comes back ready: the board takes moves at once and, as in a new game, the
  // clock starts with the next one. A faded board that waits for Resume looks broken (#153).
  const restored = status === 'paused' ? 'ready' : status;
  if (isDay(day)) return { ok: true, state: { ...fields, day, status: restored } };
  return { ok: true, state: { ...fields, status: restored } };
}
