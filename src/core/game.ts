import { isSolved, isValid, move, slide } from './puzzle';
import { isSolvable } from './solvability';
import type { Direction, PuzzleState, Tile } from './types';

/** Where the board came from: a random game, the daily puzzle, or a shared link or the Lab. */
export type GameMode = 'classic' | 'daily' | 'shared';

interface GameFields {
  readonly mode: GameMode;
  /** The UTC date (YYYY-MM-DD) of a daily puzzle, which the result names; absent otherwise. */
  readonly day?: string;
  readonly start: PuzzleState;
  readonly board: PuzzleState;
  /** Boards before the current one, oldest first; undo pops from the end. */
  readonly past: readonly PuzzleState[];
  /** Boards undone, next first; a new move clears them. */
  readonly future: readonly PuzzleState[];
  /** Tiles moved, one per tile: a row shift of three tiles is three moves. Undo and redo count. */
  readonly moves: number;
  /** Play time before the current run of the clock; see `elapsedMs`. */
  readonly accumulatedMs: number;
  /** Hints asked for in this game. */
  readonly hints: number;
  /** True once a hint or the solver was used; such games do not count as records. */
  readonly assisted: boolean;
}

/**
 * A game. The status is a tagged union: only a playing game has a running clock (`resumedAt`).
 * A ready game waits for a move to start it: a new game, or a saved one opened again. Time never
 * comes from the clock inside the core; every action brings its own `now`.
 */
export type GameState =
  | (GameFields & { readonly status: 'ready' | 'paused' | 'solved' })
  | (GameFields & { readonly status: 'playing'; readonly resumedAt: number });

export type GameAction =
  | {
      readonly type: 'newGame';
      readonly board: PuzzleState;
      readonly mode: GameMode;
      readonly day?: string;
      readonly now: number;
    }
  | { readonly type: 'move'; readonly tile: Tile; readonly now: number }
  | { readonly type: 'slide'; readonly direction: Direction; readonly now: number }
  | { readonly type: 'undo'; readonly now: number }
  | { readonly type: 'redo'; readonly now: number }
  | { readonly type: 'pause'; readonly now: number }
  | { readonly type: 'resume'; readonly now: number }
  /** The player asked for a hint. It needs no time: a hint moves nothing and starts no clock. */
  | { readonly type: 'hint' }
  /** The player let the solver finish the game; its moves arrive as ordinary moves. */
  | { readonly type: 'assist' };

/** A new game in `ready` status: the clock starts with the first move. */
export function createGame(board: PuzzleState, mode: GameMode, day?: string): GameState {
  return {
    status: 'ready',
    mode,
    ...(day === undefined ? {} : { day }),
    start: board,
    board,
    past: [],
    future: [],
    moves: 0,
    accumulatedMs: 0,
    hints: 0,
    assisted: false,
  };
}

/** Play time at `now`. Never negative, even if the system clock goes backwards. */
export function elapsedMs(state: GameState, now: number): number {
  return state.status === 'playing'
    ? state.accumulatedMs + Math.max(0, now - state.resumedAt)
    : state.accumulatedMs;
}

/** The shared fields without the status and clock, to build a state with another status. */
const fieldsOf = (state: GameState): GameFields => ({
  mode: state.mode,
  ...(state.day === undefined ? {} : { day: state.day }),
  start: state.start,
  board: state.board,
  past: state.past,
  future: state.future,
  moves: state.moves,
  accumulatedMs: state.accumulatedMs,
  hints: state.hints,
  assisted: state.assisted,
});

/** Tiles that moved between two boards one action apart: the distance the blank traveled. */
function tilesMoved(from: PuzzleState, to: PuzzleState): number {
  const [a, b] = [from.tiles.indexOf(0), to.tiles.indexOf(0)];
  const { cols } = from;
  return Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) + Math.abs((a % cols) - (b % cols));
}

/**
 * Puts `next` on the board with the given history. Starts the clock on the first move, and ends
 * the game the moment the board is solved: there is no delayed check (old problem 4).
 */
function advance(
  state: GameState,
  next: PuzzleState,
  history: Pick<GameFields, 'past' | 'future'>,
  now: number,
): GameState {
  const fields: GameFields = {
    ...fieldsOf(state),
    ...history,
    board: next,
    moves: state.moves + tilesMoved(state.board, next),
  };
  if (isSolved(next)) return { ...fields, status: 'solved', accumulatedMs: elapsedMs(state, now) };
  const resumedAt = state.status === 'playing' ? state.resumedAt : now;
  return { ...fields, status: 'playing', resumedAt };
}

/** Moves, undo and redo apply to a ready game, which they start, and to a playing one. */
const takesMoves = (state: GameState): boolean =>
  state.status === 'ready' || state.status === 'playing';

/** A move or slide. */
function play(state: GameState, next: PuzzleState, now: number): GameState {
  if (!takesMoves(state) || next === state.board) return state;
  return advance(state, next, { past: [...state.past, state.board], future: [] }, now);
}

/**
 * The only place game state changes. Actions that cannot apply (a move after the win, undo with
 * nothing to undo, a malformed board) return the same object, so the store can skip a render.
 */
export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'newGame': {
      // Boards from links and saves reach here too; a bad one must not replace a game.
      const { board } = action;
      const playable = isValid(board) && isSolvable(board) && !isSolved(board);
      return playable ? createGame(board, action.mode, action.day) : state;
    }
    case 'move':
      return play(state, move(state.board, action.tile), action.now);
    case 'slide':
      return play(state, slide(state.board, action.direction), action.now);
    case 'undo': {
      const previous = state.past.at(-1);
      if (!takesMoves(state) || previous === undefined) return state;
      const history = { past: state.past.slice(0, -1), future: [state.board, ...state.future] };
      return advance(state, previous, history, action.now);
    }
    case 'redo': {
      const [next, ...rest] = state.future;
      if (!takesMoves(state) || next === undefined) return state;
      return advance(state, next, { past: [...state.past, state.board], future: rest }, action.now);
    }
    case 'pause':
      return state.status === 'playing'
        ? { ...fieldsOf(state), status: 'paused', accumulatedMs: elapsedMs(state, action.now) }
        : state;
    case 'resume':
      return state.status === 'paused'
        ? { ...fieldsOf(state), status: 'playing', resumedAt: action.now }
        : state;
    case 'hint':
      // A paused board is hidden, and a solved one needs no hint.
      return state.status === 'ready' || state.status === 'playing'
        ? { ...state, hints: state.hints + 1, assisted: true }
        : state;
    case 'assist':
      return state.status === 'ready' || state.status === 'playing'
        ? { ...state, assisted: true }
        : state;
  }
}
