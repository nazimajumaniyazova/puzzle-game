import type { WinResult } from '../core/index';
import { stars } from '../core/index';
import { formatTime } from './format';

interface WinSummary {
  readonly timeMs: number;
  readonly moves: number;
  readonly result: WinResult;
  /** A daily game whose result can be shared: not inside a game portal's frame (ADR-0010). */
  readonly shareable: boolean;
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

const CONFETTI_PIECES = 36;

/**
 * Pieces of confetti that fall through the dialog once and are removed. Not for players who ask for
 * reduced motion; the positions are random because they only decorate.
 */
function throwConfetti(dialog: HTMLDialogElement): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (typeof dialog.animate !== 'function') return;
  for (let i = 0; i < CONFETTI_PIECES; i++) {
    const piece = document.createElement('i');
    piece.className = 'confetti';
    piece.style.left = `${String(Math.random() * 100)}%`;
    dialog.append(piece);
    const fall = piece.animate(
      [{ transform: 'translateY(-20px)' }, { transform: 'translateY(440px) rotate(520deg)' }],
      { duration: 900 + Math.random() * 700, delay: Math.random() * 400 },
    );
    fall.addEventListener('finish', () => {
      piece.remove();
    });
  }
}

/**
 * The win screen on a native modal `<dialog>`: the browser traps focus inside it, closes it on
 * Escape and makes the rest of the page inert, with no code of ours. Its title names it for
 * screen readers, and a summary of the result describes it: focus lands on Play again, so a screen
 * reader reads the dialog's name and description and nothing else (#142).
 */
export function createWinDialog(actions: WinDialogActions): WinDialogView {
  const element = document.createElement('dialog');
  element.className = 'dialog';
  element.setAttribute('aria-labelledby', 'win-title');
  element.setAttribute('aria-describedby', 'win-summary win-note');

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

  // Hidden, so reading the dialog line by line does not meet the result twice: a description
  // still reads hidden text that it points at.
  const summary = document.createElement('p');
  summary.id = 'win-summary';
  summary.hidden = true;

  // An optimum found after the dialog opened is said here: the page behind a modal dialog is
  // inert, so the page's own live region is silent while the dialog is open.
  const spoken = document.createElement('p');
  spoken.className = 'visually-hidden';
  spoken.setAttribute('aria-live', 'polite');
  // True until the task that opened the dialog ends: an optimum known by then goes into the
  // description, which the screen reader reads on focus, and is not said a second time.
  let opening = false;

  const note = document.createElement('p');
  note.id = 'win-note';
  note.className = 'dialog-note';

  const again = document.createElement('button');
  again.type = 'button';
  again.className = 'button';
  again.textContent = 'Play again';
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

  // Stars against the optimum, once it is known. An image to screen readers: three star characters
  // would be read one by one as "black star, white star".
  const rating = document.createElement('div');
  rating.className = 'stars';
  rating.setAttribute('role', 'img');
  rating.title = 'Three stars for an optimal solution, two within 50% of it';
  let played = 0;
  element.append(title, rating, list, summary, note, shareNote, spoken, form);
  element.addEventListener('close', () => {
    actions.closed();
  });

  const setOptimum = (count: number | undefined): void => {
    const earned = count === undefined ? 0 : stars(played, count);
    rating.textContent = count === undefined ? '' : '★'.repeat(earned) + '☆'.repeat(3 - earned);
    // Empty until the optimum is known, and then not an image of nothing.
    rating.toggleAttribute('aria-hidden', count === undefined);
    rating.setAttribute('aria-label', `${String(earned)} of 3 stars`);
    optimum.textContent = count === undefined ? '' : String(count);
    optimumTerm.hidden = count === undefined;
    optimum.hidden = count === undefined;
    solution.hidden = count === undefined;
  };

  const describe = (): void => {
    const parts = [`Time ${time.textContent}.`, `Moves ${moves.textContent}.`];
    if (!optimum.hidden) parts.push(`Optimum ${optimum.textContent}.`);
    summary.textContent = parts.join(' ');
  };

  return {
    element,
    showOptimum(count) {
      setOptimum(count);
      if (opening) describe();
      else spoken.textContent = `Optimum ${String(count)}.`;
    },
    show({ timeMs, moves: count, result, shareable }) {
      played = count;
      setOptimum(undefined);
      shareResult.hidden = !shareable;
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
      spoken.textContent = '';
      describe();
      // Set on opening, not when built: an element that has autofocus when it joins the page is
      // focused at once, which a frame from another site refuses with a console error.
      again.autofocus = true;
      element.showModal();
      throwConfetti(element);
      opening = true;
      setTimeout(() => {
        opening = false;
      });
    },
  };
}
