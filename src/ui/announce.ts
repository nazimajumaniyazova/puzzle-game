import type { GameState, PuzzleState } from '../core/index';

const count = (moves: number): string => `${String(moves)} ${moves === 1 ? 'move' : 'moves'}`;

/** "7", "7 and 8", "13, 14 and 15". */
const list = (items: readonly number[]): string => {
  const words = items.map(String);
  const last = words.pop() ?? '';
  return words.length === 0 ? last : `${words.join(', ')} and ${last}`;
};

/** The tiles that changed cells and where they went; they travel opposite to the blank. */
function describeMove(prev: PuzzleState, next: PuzzleState): string {
  const from = prev.tiles.indexOf(0);
  const to = next.tiles.indexOf(0);
  const rows = Math.floor(to / next.cols) - Math.floor(from / next.cols);
  const columns = (to % next.cols) - (from % next.cols);
  const direction = rows === 0 ? (columns > 0 ? 'left' : 'right') : rows > 0 ? 'up' : 'down';
  const moved = next.tiles.filter((tile, index) => tile !== 0 && prev.tiles[index] !== tile);
  return `${list(moved)} moved ${direction}`;
}

/**
 * What a screen reader should hear about a change of game state, or null for nothing. A sighted
 * player sees tiles slide; without this a blind player hears only the focused tile, if anything.
 * The move count ends every move, so two identical moves in a row still read as new text.
 */
export function announce(prev: GameState, next: GameState): string | null {
  if (next.start !== prev.start) {
    const size = `${String(next.board.rows)} by ${String(next.board.cols)}`;
    return next.day === undefined ? `New ${size} game.` : `Daily puzzle of ${next.day}, ${size}.`;
  }
  if (next.board !== prev.board) {
    // Undo and redo put back a board the game kept, so the object itself tells them apart.
    const prefix =
      prev.past.at(-1) === next.board ? 'Undo: ' : prev.future[0] === next.board ? 'Redo: ' : '';
    const solved = next.status === 'solved' && prev.status !== 'solved' ? ' Solved!' : '';
    return `${prefix}${describeMove(prev.board, next.board)}. ${count(next.moves)}.${solved}`;
  }
  if (next.status === 'paused' && prev.status !== 'paused') return 'Paused.';
  if (prev.status === 'paused' && next.status !== 'paused') return 'Resumed.';
  return null;
}

/** A hint as both the screen reader and the line under the controls say it. */
export function describeHint(hint: { readonly tile: number; readonly optimal: boolean }): string {
  return `Hint: move ${String(hint.tile)}, ${hint.optimal ? 'an optimal' : 'a strategy'} move.`;
}

export interface LiveRegion {
  readonly element: HTMLElement;
  say(text: string): void;
}

/**
 * A polite live region that only screen readers perceive: the same events are already visible on
 * the board, so showing the text too would repeat them. It is separate from the header's notice,
 * so a move cannot overwrite a warning such as "Progress cannot be saved".
 */
export function createLiveRegion(): LiveRegion {
  const element = document.createElement('p');
  element.className = 'visually-hidden';
  // aria-live rather than role="status", which the header's notice already has: one status per
  // page keeps "the status message" unambiguous.
  element.setAttribute('aria-live', 'polite');
  element.setAttribute('aria-atomic', 'true');
  return {
    element,
    say(text) {
      element.textContent = text;
    },
  };
}
