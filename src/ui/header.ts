import type { GameState } from '../core/index';
import { formatTime } from './format';
import type { Theme } from './theme';
import { THEMES } from './theme';

/** Board sizes offered in the menu; the 2022 game had the same range. */
const SIZES = [3, 4, 5, 6, 7, 8] as const;

const THEME_NAMES: Readonly<Record<Theme, string>> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

export interface HeaderActions {
  newGame(size: number): void;
  daily(): void;
  share(): void;
  undo(): void;
  redo(): void;
  hint(): void;
  solve(): void;
  togglePause(): void;
  showRecords(): void;
  showLab(): void;
  showPictures(): void;
  togglePeek(): void;
  toggleSound(): void;
  setTheme(theme: Theme): void;
}

/** Sound is on, off, or impossible because the browser has no Web Audio. */
export type SoundState = 'on' | 'off' | 'unavailable';

export interface HeaderView {
  readonly element: HTMLElement;
  /** Shows the game's moves and the state of the buttons. */
  render(state: GameState): void;
  /** Shows the play time; the clock calls it once per second while the game runs. */
  showTime(ms: number): void;
  /** Shows the chosen theme in its menu. */
  showTheme(theme: Theme): void;
  /** Offers Peek only while the tiles show a picture, pressed while the picture is shown whole. */
  showPeek(available: boolean, on: boolean): void;
  /** Shows the sound toggle's state. */
  showSound(state: SoundState): void;
  /** Shows a message in a polite live region, for example that progress cannot be saved. */
  showNotice(text: string): void;
  /** Shows the current hint, or clears it with an empty string. Not live: main announces it. */
  showHint(text: string): void;
  /**
   * Shows the daily puzzle's day and countdown, or hides the line with an empty string. Not live:
   * a screen reader would hear every second.
   */
  showDaily(text: string): void;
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
  const daily = button('Daily puzzle', () => {
    actions.daily();
  });
  const share = button('Share puzzle', () => {
    actions.share();
  });
  const undo = button('Undo', () => {
    actions.undo();
  });
  const redo = button('Redo', () => {
    actions.redo();
  });
  const hint = button('Hint', () => {
    actions.hint();
  });
  const solve = button('Solve for me', () => {
    actions.solve();
  });
  const pause = button('Pause', () => {
    actions.togglePause();
  });

  const records = button('Records', () => {
    actions.showRecords();
  });
  const lab = button('Lab', () => {
    actions.showLab();
  });
  const picture = button('Picture', () => {
    actions.showPictures();
  });
  // A toggle like Sound: hidden, not disabled, when there is no picture to see.
  const peek = button('Peek', () => {
    actions.togglePeek();
  });
  peek.hidden = true;

  // A toggle button: aria-pressed tells screen readers whether sound is on, the name stays the same.
  const sound = button('Sound', () => {
    actions.toggleSound();
  });

  // Unlike Size, a theme applies at once: trying one with the arrow keys loses nothing.
  const themeLabel = create('label', 'theme', 'Theme ');
  const theme = create('select', 'select');
  for (const name of THEMES) {
    const option = create('option', '', THEME_NAMES[name]);
    option.value = name;
    theme.append(option);
  }
  theme.addEventListener('change', () => {
    const chosen = THEMES.find((name) => name === theme.value);
    if (chosen !== undefined) actions.setTheme(chosen);
  });
  themeLabel.append(theme);

  const controls = create('div', 'controls');
  controls.append(
    sizeLabel,
    newGame,
    daily,
    share,
    undo,
    redo,
    hint,
    solve,
    pause,
    records,
    lab,
    picture,
    peek,
    sound,
    themeLabel,
  );

  const notice = create('p', 'notice');
  notice.setAttribute('role', 'status');

  const hintLine = create('p', 'hint');
  const dailyLine = create('p', 'daily');
  dailyLine.hidden = true;

  element.append(stats, controls, dailyLine, hintLine, notice);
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
      // Help applies before the first move and while playing, like a move does.
      const helps = playing || state.status === 'ready';
      setDisabled(hint, !helps);
      setDisabled(solve, !helps);
      pause.textContent = state.status === 'paused' ? 'Resume' : 'Pause';
      setDisabled(pause, !playing && state.status !== 'paused');
    },
    showTime(ms) {
      time.textContent = formatTime(ms);
    },
    showTheme(name) {
      theme.value = name;
    },
    showPeek(available, on) {
      peek.hidden = !available;
      peek.setAttribute('aria-pressed', String(on));
    },
    showSound(state) {
      sound.setAttribute('aria-pressed', String(state === 'on'));
      setDisabled(sound, state === 'unavailable');
    },
    showNotice(text) {
      notice.textContent = text;
    },
    showDaily(text) {
      dailyLine.textContent = text;
      dailyLine.hidden = text === '';
    },
    showHint(text) {
      hintLine.textContent = text;
    },
  };
}
