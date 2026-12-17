import { Play, X } from 'lucide';

import type { SoundState } from './header';
import { addIcon } from './icons';
import type { MoveSound } from './sound';
import { MOVE_SOUNDS } from './sound';
import type { Theme } from './theme';
import { THEMES } from './theme';
import type { TileColor } from './tile-color';
import { TILE_COLORS } from './tile-color';

const THEME_NAMES: Readonly<Record<Theme, string>> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

export interface SettingsDialogActions {
  setTheme(theme: Theme): void;
  setTileColor(color: TileColor): void;
  setMoveSound(sound: MoveSound): void;
  /** Plays the chosen move sound; false if the browser refused. */
  previewSound(): boolean;
}

/** The player's choices as the menus show them. */
interface Choices {
  readonly theme: Theme;
  readonly tileColor: TileColor;
  readonly moveSound: MoveSound;
}

export interface SettingsDialogView {
  readonly element: HTMLDialogElement;
  show(): void;
  /** Shows the stored choices in the menus. */
  showChoices(choices: Choices): void;
  /** Offers the move sound and its preview only when the browser can play sound. */
  showSound(state: SoundState): void;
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

/** A labelled menu whose options are `values`, shown as `names` gives them. */
function menu<T extends string>(
  label: string,
  values: readonly T[],
  names: (value: T) => string,
  choose: (value: T) => void,
): { readonly label: HTMLLabelElement; readonly select: HTMLSelectElement } {
  const wrapper = create('label', 'theme', label);
  const select = create('select', 'select');
  for (const value of values) {
    const option = create('option', '', names(value));
    option.value = value;
    select.append(option);
  }
  select.addEventListener('change', () => {
    const chosen = values.find((value) => value === select.value);
    if (chosen !== undefined) choose(chosen);
  });
  wrapper.append(select);
  return { label: wrapper, select };
}

/**
 * Theme, tile color and move sound on a native modal `<dialog>`, like the other dialogs. Each
 * choice applies at once: trying one with the arrow keys loses nothing.
 */
export function createSettingsDialog(actions: SettingsDialogActions): SettingsDialogView {
  const element = create('dialog', 'dialog preferences');
  element.setAttribute('aria-labelledby', 'settings-title');
  const title = create('h2', 'dialog-title', 'Settings');
  title.id = 'settings-title';

  const same = (value: string): string => value;
  const theme = menu(
    'Theme ',
    THEMES,
    (name) => THEME_NAMES[name],
    (name) => {
      actions.setTheme(name);
    },
  );
  const color = menu('Tile color', TILE_COLORS, same, (name) => {
    actions.setTileColor(name);
  });
  const sound = menu('Move sound', MOVE_SOUNDS, same, (name) => {
    actions.setMoveSound(name);
  });

  const preview = button('Preview', () => {
    if (!actions.previewSound()) preview.textContent = 'Unavailable';
  });
  addIcon(preview, Play);
  const close = button('Close', () => {
    element.close();
  });
  addIcon(close, X);
  const footer = create('div', 'dialog-actions');
  footer.append(preview, close);

  element.append(title, theme.label, color.label, sound.label, footer);

  // Closing a modal dialog gives focus back to the control that opened it, but WebKit leaves it on
  // the menu inside, where arrow keys would go on changing the menu instead of moving tiles. Escape
  // is handled on cancel, which comes at once; close comes a task later and catches the Close button.
  const leave = (): void => {
    const inside = document.activeElement;
    if (inside instanceof HTMLElement && element.contains(inside)) inside.blur();
  };
  element.addEventListener('cancel', leave);
  element.addEventListener('close', leave);

  return {
    element,
    show() {
      element.showModal();
    },
    showChoices(choices) {
      theme.select.value = choices.theme;
      color.select.value = choices.tileColor;
      sound.select.value = choices.moveSound;
    },
    showSound(state) {
      const unavailable = state === 'unavailable';
      preview.disabled = unavailable;
      sound.select.disabled = unavailable;
    },
  };
}
