import type { WinResult } from '../core/index';
import { formatTime } from './format';

interface WinSummary {
  readonly timeMs: number;
  readonly moves: number;
  readonly result: WinResult;
}

export interface WinDialogActions {
  playAgain(): void;
  /** Called however the dialog closes, so the page can put focus back on the board. */
  closed(): void;
}

export interface WinDialogView {
  readonly element: HTMLDialogElement;
  show(summary: WinSummary): void;
}

/** "1:23", then the best on this size: either this game set it, or what it is. */
const withBest = (value: string, isNew: boolean, best: string | undefined): string => {
  if (isNew) return `${value}, new best`;
  return best === undefined ? value : `${value}, best ${best}`;
};

/**
 * The win screen on a native modal `<dialog>`: the browser traps focus inside it, closes it on
 * Escape and makes the rest of the page inert, with no code of ours. Its title names it for
 * screen readers.
 */
export function createWinDialog(actions: WinDialogActions): WinDialogView {
  const element = document.createElement('dialog');
  element.className = 'dialog';
  element.setAttribute('aria-labelledby', 'win-title');

  const title = document.createElement('h2');
  title.id = 'win-title';
  title.className = 'dialog-title';
  title.textContent = 'Solved!';

  const list = document.createElement('dl');
  list.className = 'results';
  const row = (label: string): HTMLElement => {
    const term = document.createElement('dt');
    term.textContent = label;
    const value = document.createElement('dd');
    list.append(term, value);
    return value;
  };
  const time = row('Time');
  const moves = row('Moves');

  const note = document.createElement('p');
  note.className = 'dialog-note';

  const again = document.createElement('button');
  again.type = 'button';
  again.className = 'button';
  again.textContent = 'Play again';
  again.autofocus = true;
  again.addEventListener('click', () => {
    element.close();
    actions.playAgain();
  });

  // A form with method="dialog" closes the dialog on submit, like Escape does.
  const form = document.createElement('form');
  form.method = 'dialog';
  form.className = 'dialog-actions';
  const close = document.createElement('button');
  close.className = 'button';
  close.textContent = 'Close';
  form.append(again, close);

  element.append(title, list, note, form);
  element.addEventListener('close', () => {
    actions.closed();
  });

  return {
    element,
    show({ timeMs, moves: count, result }) {
      const { counted } = result;
      // A game that does not count is not compared with the records either.
      const best = counted ? result.best : undefined;
      const bestTime = best === undefined ? undefined : formatTime(best.timeMs);
      const bestMoves = best === undefined ? undefined : String(best.moves);
      time.textContent = withBest(formatTime(timeMs), result.newTime, bestTime);
      moves.textContent = withBest(String(count), result.newMoves, bestMoves);
      note.textContent = counted
        ? ''
        : 'Games from a puzzle link or with hints do not set records.';
      note.hidden = counted;
      element.showModal();
    },
  };
}
