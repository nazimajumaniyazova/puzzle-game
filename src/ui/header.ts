import type { IconNode } from 'lucide';
import {
  CalendarDays,
  Eye,
  FlaskConical,
  Footprints,
  Grid2X2,
  Images,
  Lightbulb,
  Pause,
  Play,
  Redo2,
  Settings2,
  Share2,
  Shuffle,
  Timer,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
  WandSparkles,
} from 'lucide';

import type { GameMode, GameState } from '../core/index';
import { formatTime } from './format';
import { addIcon } from './icons';

/** Board sizes offered in the menu; the 2022 game had the same range. */
const SIZES = [3, 4, 5, 6, 7, 8] as const;

/** The heading over the controls: what kind of game is on the board. */
const MODE_NAMES: Readonly<Record<GameMode, string>> = {
  classic: 'Classic puzzle',
  daily: 'Daily puzzle',
  shared: 'Shared puzzle',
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
  showSettings(): void;
}

/** Sound is on, off, or impossible because the browser has no Web Audio. */
export type SoundState = 'on' | 'off' | 'unavailable';

export interface HeaderView {
  readonly element: HTMLElement;
  /** Shows the game's mode, moves, fewest moves on this size (`best`) and the state of the buttons. */
  render(state: GameState, best: number | undefined): void;
  /** Shows the play time; the clock calls it once per second while the game runs. */
  showTime(ms: number): void;
  /** Offers Peek only while the tiles show a picture, pressed while the picture is shown whole. */
  showPeek(available: boolean, on: boolean): void;
  /** Offers Share puzzle, which a game portal's frame leaves out (ADR-0010). */
  showShare(available: boolean): void;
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
  /**
   * Puts the board between the stats and the move buttons, where it is on screen, so Tab and a
   * screen reader meet it there (ADR-0003).
   */
  holdBoard(board: HTMLElement): void;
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

/** A label and a value under an icon; the value is updated in place. */
const stat = (label: string, symbol: IconNode, list: HTMLElement): HTMLElement => {
  const item = create('div', 'stat');
  const value = create('dd', 'stat-value');
  item.append(create('dt', 'stat-label', label), value);
  addIcon(item, symbol);
  list.append(item);
  return value;
};

/** A button that shows only its icon; the name stays for screen readers and as a tooltip. */
const iconOnly = (node: HTMLButtonElement, symbol: IconNode | undefined): HTMLButtonElement => {
  node.title = node.textContent;
  node.setAttribute('aria-label', node.title);
  node.textContent = '';
  if (symbol !== undefined) addIcon(node, symbol);
  return node;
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
  const time = stat('Time', Timer, stats);
  const moves = stat('Moves', Footprints, stats);
  const best = stat('Best', Trophy, stats);
  if (best.parentElement !== null) best.parentElement.title = 'Fewest moves on this size';

  const sizeLabel = create('label', 'size', 'Board size');
  const size = create('select', 'select');
  for (const n of SIZES) {
    const option = create('option', '', `${String(n)}×${String(n)}`);
    option.value = String(n);
    size.append(option);
  }
  sizeLabel.append(size);
  addIcon(sizeLabel, Grid2X2);

  // Picking a size starts a game of that size at once, like New game does.
  const startGame = (): void => {
    actions.newGame(Number(size.value));
  };
  size.addEventListener('change', startGame);
  const newGame = button('New game', startGame);
  addIcon(newGame, Shuffle);
  const daily = button('Daily puzzle', () => {
    actions.daily();
  });
  addIcon(daily, CalendarDays);
  const share = iconOnly(
    button('Share puzzle', () => {
      actions.share();
    }),
    Share2,
  );
  const undo = button('Undo', () => {
    actions.undo();
  });
  addIcon(undo, Undo2);
  const redo = button('Redo', () => {
    actions.redo();
  });
  addIcon(redo, Redo2);
  const hint = button('Hint', () => {
    actions.hint();
  });
  addIcon(hint, Lightbulb);
  const solve = button('Solve for me', () => {
    actions.solve();
  });
  addIcon(solve, WandSparkles);
  const pause = button('Pause', () => {
    actions.togglePause();
  });

  const records = button('Records', () => {
    actions.showRecords();
  });
  addIcon(records, Trophy);
  const lab = button('Lab', () => {
    actions.showLab();
  });
  addIcon(lab, FlaskConical);
  // A short label on screen; the name says what the button opens.
  const picture = button('Gallery', () => {
    actions.showPictures();
  });
  picture.setAttribute('aria-label', 'Picture gallery');
  addIcon(picture, Images);
  // A toggle like Sound: hidden, not disabled, when there is no picture to see.
  const peek = button('Peek', () => {
    actions.togglePeek();
  });
  peek.hidden = true;
  addIcon(peek, Eye);

  // A toggle button: aria-pressed tells screen readers whether sound is on, the name stays the same.
  // Its icon follows the state, so showSound draws it.
  const sound = iconOnly(
    button('Sound', () => {
      actions.toggleSound();
    }),
    undefined,
  );
  const settings = iconOnly(
    button('Settings', () => {
      actions.showSettings();
    }),
    Settings2,
  );
  sound.classList.add('round');
  settings.classList.add('round');

  const nav = create('nav', 'nav');
  nav.append(daily, picture, lab, records);
  const top = create('div', 'top');
  top.append(nav, sound, settings);

  const mode = create('h2', 'mode');
  const row = create('div', 'row');
  row.append(mode, peek, share);
  const tools = create('div', 'tools');
  tools.append(undo, redo, hint, pause);
  const setup = create('div', 'setup');
  setup.append(sizeLabel, newGame);
  const dailyLine = create('p', 'daily');
  dailyLine.hidden = true;
  const status = create('div', 'status');
  status.append(row, dailyLine, stats);
  const buttons = create('div', 'actions');
  buttons.append(tools, setup, solve);
  const controls = create('section', 'controls');
  controls.append(status, buttons);

  const hintLine = create('p', 'hint');
  const notice = create('p', 'notice');
  notice.setAttribute('role', 'status');
  const messages = create('div', 'messages');
  messages.append(hintLine, notice);

  element.append(top, controls, messages);
  time.textContent = formatTime(0);

  return {
    element,
    render(state, fewest) {
      mode.textContent = MODE_NAMES[state.mode];
      best.textContent = fewest === undefined ? '—' : String(fewest);
      daily.classList.toggle('active', state.mode === 'daily');

      moves.textContent = String(state.moves);
      // The select follows the board, which a daily puzzle, a link or a restored game can resize.
      size.value = String(state.board.rows);
      const playing = state.status === 'playing';
      // A ready game (new, or restored on opening) takes moves like a playing one, and so does help.
      const active = playing || state.status === 'ready';
      setDisabled(undo, !active || state.past.length === 0);
      setDisabled(redo, !active || state.future.length === 0);
      setDisabled(hint, !active);
      setDisabled(solve, !active);
      const paused = state.status === 'paused';
      pause.textContent = paused ? 'Resume' : 'Pause';
      addIcon(pause, paused ? Play : Pause);
      setDisabled(pause, !playing && !paused);
    },
    showTime(ms) {
      time.textContent = formatTime(ms);
    },
    showShare(available) {
      share.hidden = !available;
    },
    showPeek(available, on) {
      peek.hidden = !available;
      peek.setAttribute('aria-pressed', String(on));
    },
    showSound(state) {
      sound.replaceChildren();
      addIcon(sound, state === 'on' ? Volume2 : VolumeX);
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
    holdBoard(board) {
      status.after(board);
    },
  };
}
