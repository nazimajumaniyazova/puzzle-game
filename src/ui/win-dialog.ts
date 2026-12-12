import type { WinResult } from '../core/index';
import { formatTime } from './format';

interface WinSummary {
  readonly timeMs: number;
  readonly moves: number;
  readonly result: WinResult;
  /** A daily game, whose result can be shared. */
  readonly daily: boolean;
}

export interface WinDialogActions {
  playAgain(): void;
  /** Plays the optimal solution back on the board, from the starting board. */
  showSolution(): void;
  /**
   * Passes on a daily result and resolves to a message for the player, or '' if the share sheet
   * said enough. The dialog stays open and shows the message itself: the page behind a modal
   * dialog is inert, so a notice there would be neither seen nor heard.
   */
  shareResult(): Promise<string>;
  /** Called however the dialog closes, so the page can put focus back on the board. */
  closed(): void;
}

export interface WinDialogView {
  readonly element: HTMLDialogElement;
  show(summary: WinSummary): void;
  /**
   * Adds the optimum, which may arrive after the dialog opened: the background search can still
   * be running when the player wins.
   */
  showOptimum(moves: number): void;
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
  const row = (label: string): readonly [HTMLElement, HTMLElement] => {
    const term = document.createElement('dt');
    term.textContent = label;
    const value = document.createElement('dd');
    list.append(term, value);
    return [term, value];
  };
  const [, time] = row('Time');
  const [, moves] = row('Moves');
  const [optimumTerm, optimum] = row('Optimum');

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

  const solution = document.createElement('button');
  solution.type = 'button';
  solution.className = 'button';
  solution.textContent = 'Show optimal solution';
  solution.addEventListener('click', () => {
    element.close();
    actions.showSolution();
  });

  const shareResult = document.createElement('button');
  shareResult.type = 'button';
  shareResult.className = 'button';
  shareResult.textContent = 'Share result';
  const shareNote = document.createElement('p');
  shareNote.className = 'dialog-note';
  shareNote.setAttribute('role', 'status');
  shareResult.addEventListener('click', () => {
    void actions.shareResult().then((message) => {
      shareNote.textContent = message;
    });
  });

  // A form with method="dialog" closes the dialog on submit, like Escape does.
  const form = document.createElement('form');
  form.method = 'dialog';
  form.className = 'dialog-actions';
  const close = document.createElement('button');
  close.className = 'button';
  close.textContent = 'Close';
  form.append(again, shareResult, solution, close);

  element.append(title, list, note, shareNote, form);
  element.addEventListener('close', () => {
    actions.closed();
  });

  const setOptimum = (count: number | undefined): void => {
    optimum.textContent = count === undefined ? '' : String(count);
    optimumTerm.hidden = count === undefined;
    optimum.hidden = count === undefined;
    solution.hidden = count === undefined;
  };

  return {
    element,
    showOptimum: setOptimum,
    show({ timeMs, moves: count, result, daily }) {
      setOptimum(undefined);
      shareResult.hidden = !daily;
      shareNote.textContent = '';
      const { counted } = result;
      // A game that does not count is not compared with the records either.
      const best = counted ? result.best : undefined;
      const bestTime = best === undefined ? undefined : formatTime(best.timeMs);
      const bestMoves = best === undefined ? undefined : String(best.moves);
      time.textContent = withBest(formatTime(timeMs), result.newTime, bestTime);
      moves.textContent = withBest(String(count), result.newMoves, bestMoves);
      note.textContent = counted
        ? ''
        : 'Games from a puzzle link, or with hints or Solve for me, do not set records.';
      note.hidden = counted;
      element.showModal();
    },
  };
}
