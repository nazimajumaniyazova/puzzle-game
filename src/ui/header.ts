import {
  CalendarDays,
  createElement,
  Eye,
  FlaskConical,
  Footprints,
  Grid2X2,
  type IconNode,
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
  X,
} from 'lucide';

import type { GameState } from '../core/index';
import { formatTime } from './format';
import { accent, wins } from './rewards';
import type { MoveSound } from './sound';
import { MOVE_SOUNDS, resolveSound } from './sound';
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
  moveSound: MoveSound;
  chooseSound(choice: MoveSound): void;
  previewSound(): boolean;
  setTheme(theme: Theme): void;
}

/** Sound is on, off, or impossible because the browser has no Web Audio. */
export type SoundState = 'on' | 'off' | 'unavailable';

export interface HeaderView {
  readonly element: HTMLElement;
  /** Shows the game's moves and the state of the buttons. */
  render(state: GameState, best?: number): void;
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

  const sizeLabel = create('label', 'size', 'Board size');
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

  const icon = (target: Element | null, symbol: IconNode) => {
    const svg = createElement(symbol);
    svg.setAttribute('aria-hidden', 'true');
    target?.prepend(svg);
  };
  const top = create('div', 'top');
  const nav = create('nav', 'nav');
  picture.textContent = 'Gallery';
  picture.setAttribute('aria-label', 'Picture gallery');
  icon(daily, CalendarDays);
  icon(picture, Images);
  icon(lab, FlaskConical);
  icon(records, Trophy);
  nav.append(daily, picture, lab, records);
  const options = create('dialog', 'dialog preferences');
  options.setAttribute('aria-label', 'Settings');
  const settings = button('Settings', () => {
    options.showModal();
  });
  const close = button('Close', () => {
    options.close();
  });
  icon(close, X);

  for (const b of [settings, sound]) {
    b.title = b.textContent;
    b.setAttribute('aria-label', b.title);
    b.textContent = '';
    b.classList.add('round');
  }
  icon(settings, Settings2);
  const palette = create('label', 'theme', 'Tile color');
  const colors = create('select', 'select');
  const refresh = () => {
    colors.replaceChildren();
    for (const [name, limit] of [
      ['Violet', 0],
      ['Ocean', 1],
      ['Rose', 5],
    ] as const) {
      const option = create(
        'option',
        '',
        name + (wins() < limit ? ' · ' + String(limit) + (limit === 1 ? ' win' : ' wins') : ''),
      );
      option.disabled = wins() < limit;
      option.value = name;
      colors.append(option);
    }
    colors.value = accent();
    updatePreview();
  };
  settings.addEventListener('click', refresh);
  colors.onchange = () => {
    accent(colors.value);
    updatePreview();
  };
  palette.append(colors);

  const audioLabel = create('label', 'theme', 'Move sound');
  const choice = create('select', 'select');
  for (const name of MOVE_SOUNDS) choice.append(create('option', '', name));
  choice.value = actions.moveSound;
  choice.onchange = () => {
    const selected = MOVE_SOUNDS.find((name) => name === choice.value);
    if (selected) actions.chooseSound(selected);
    updatePreview();
  };
  audioLabel.append(choice);
  const preview = button('Preview', () => {
    if (!actions.previewSound()) preview.textContent = 'Unavailable';
  });
  const updatePreview = () => {
    const selected = MOVE_SOUNDS.find((name) => name === choice.value);
    if (!selected) return;
    preview.textContent = 'Preview · ' + resolveSound(selected, colors.value);
    icon(preview, Play);
  };
  const footer = create('div', 'dialog-actions');
  footer.append(preview, close);
  options.append(create('h2', 'dialog-title', 'Settings'), themeLabel, palette, audioLabel, footer);
  top.append(nav, sound, settings);
  const controls = create('section', 'controls');
  const mode = create('h2', 'mode');
  const row = create('div', 'row');
  const shareName = share.textContent;
  share.title = shareName;
  share.setAttribute('aria-label', shareName);
  share.textContent = '';
  icon(share, Share2);
  row.append(mode, peek, share);
  const bestValue = stat('Best', stats);
  icon(time.parentElement, Timer);
  icon(moves.parentElement, Footprints);
  icon(bestValue.parentElement, Trophy);
  const tools = create('div', 'tools');
  icon(undo, Undo2);
  icon(redo, Redo2);
  icon(hint, Lightbulb);
  icon(peek, Eye);
  icon(newGame, Shuffle);
  icon(solve, WandSparkles);
  tools.append(undo, redo, hint, pause);
  const setup = create('div', 'setup');

  icon(sizeLabel, Grid2X2);
  setup.append(sizeLabel, newGame);
  const notice = create('p', 'notice');
  notice.setAttribute('role', 'status');

  const hintLine = create('p', 'hint');
  const dailyLine = create('p', 'daily');
  dailyLine.hidden = true;

  controls.append(row, dailyLine, stats, tools, setup, solve);
  const messages = create('div', 'messages');
  messages.append(hintLine, notice);
  element.append(top, controls, messages, options);
  time.textContent = formatTime(0);
  let shownRows: number | undefined;

  return {
    element,
    render(state, best) {
      mode.textContent =
        state.mode === 'classic'
          ? 'Classic puzzle'
          : state.mode === 'daily'
            ? 'Daily puzzle'
            : 'Shared puzzle';
      bestValue.textContent = best === undefined ? '—' : String(best);
      if (bestValue.parentElement) bestValue.parentElement.title = 'Fewest moves on this size';
      daily.classList.toggle('active', state.mode === 'daily');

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
      icon(pause, state.status === 'paused' ? Play : Pause);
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
      sound.replaceChildren();
      icon(sound, state === 'on' ? Volume2 : VolumeX);
      sound.setAttribute('aria-pressed', String(state === 'on'));
      setDisabled(sound, state === 'unavailable');
      preview.disabled = choice.disabled = state === 'unavailable';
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
