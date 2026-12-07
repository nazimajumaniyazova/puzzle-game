import type { GameState } from '../core/index';
import { formatTime } from './format';

/** Board sizes offered in the menu; the 2022 game had the same range. */
const SIZES = [3, 4, 5, 6, 7, 8] as const;

export interface HeaderActions {
  newGame(size: number): void;
  undo(): void;
  redo(): void;
  togglePause(): void;
}

export interface HeaderView {
  readonly element: HTMLElement;
  /** Shows the game's moves and the state of the buttons. */
  render(state: GameState): void;
  /** Shows the play time; the clock calls it once per second while the game runs. */
  showTime(ms: number): void;
  /** Shows a message in a polite live region, for example that progress cannot be saved. */
  showNotice(text: string): void;
}

const create = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = '',
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
};

const button = (text: string, onClick: () => void): HTMLButtonElement => {
  const node = create('button', 'button', text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
};

const setDisabled = (node: HTMLElement, disabled: boolean): void => {
  node.setAttribute('aria-disabled', String(disabled));
};

/** A label and a value; the value is updated in place. */
const stat = (label: string, list: HTMLElement): HTMLElement => {
  const item = create('div', 'stat');
  const value = create('dd', 'stat-value');
  item.append(create('dt', 'stat-label', label), value);
  list.append(item);
  return value;
};

/**
 * Time, moves and the game controls. Buttons that would do nothing are marked with aria-disabled
 * rather than disabled: a disabled button drops focus, so pressing Undo until the history runs out
 * would throw a keyboard user back to the top of the page. Clicking one is harmless, because the
 * reducer ignores actions that do not apply (only a running game can undo, redo or pause).
 */
export function createHeader(actions: HeaderActions): HeaderView {
  const element = create('header', 'header');

  const stats = create('dl', 'stats');
  const time = stat('Time', stats);
  const moves = stat('Moves', stats);

  const sizeLabel = create('label', 'size', 'Size ');
  const size = create('select', 'select');
  for (const n of SIZES) {
    const option = create('option', '', `${String(n)}×${String(n)}`);
    option.value = String(n);
    size.append(option);
  }
  sizeLabel.append(size);

  const newGame = button('New game', () => {
    actions.newGame(Number(size.value));
  });
  const undo = button('Undo', () => {
    actions.undo();
  });
  const redo = button('Redo', () => {
    actions.redo();
  });
  const pause = button('Pause', () => {
    actions.togglePause();
  });

  const controls = create('div', 'controls');
  controls.append(sizeLabel, newGame, undo, redo, pause);

  const notice = create('p', 'notice');
  notice.setAttribute('role', 'status');

  element.append(stats, controls, notice);
  time.textContent = formatTime(0);
  let shownRows: number | undefined;

  return {
    element,
    render(state) {
      moves.textContent = String(state.moves);
      // The select picks the size of the next new game; changing it does not end the current one,
      // because arrow keys change a focused select at once. It follows the board when that changes.
      if (state.board.rows !== shownRows) size.value = String(state.board.rows);
      shownRows = state.board.rows;
      const playing = state.status === 'playing';
      setDisabled(undo, !playing || state.past.length === 0);
      setDisabled(redo, !playing || state.future.length === 0);
      pause.textContent = state.status === 'paused' ? 'Resume' : 'Pause';
      setDisabled(pause, !playing && state.status !== 'paused');
    },
    showTime(ms) {
      time.textContent = formatTime(ms);
    },
    showNotice(text) {
      notice.textContent = text;
    },
  };
}
