import type { PuzzleState, Tile } from '../core/index';
import { createSolved, decodePuzzle, explainSolvability, isSolved, swapCells } from '../core/index';
import { explainBoard } from './format';

export interface LabActions {
  /** Starts a game on a playable board; the dialog has closed by then. */
  play(board: PuzzleState): void;
  /** The shortest solution, or undefined when the search gave up or cannot run. */
  solve(board: PuzzleState): Promise<readonly Tile[] | undefined>;
}

export interface LabDialogView {
  readonly element: HTMLDialogElement;
  /** Opens the Lab on a board, such as the one being played. */
  show(board: PuzzleState): void;
}

/** Board sizes offered for a fresh arrangement; a link may bring any size the game reads. */
const SIZES = [2, 3, 4, 5, 6, 7, 8] as const;
/** The shortest solution is searched up to 4×4, like the game's optimum (ADR-0004). */
const MAX_OPTIMAL_CELLS = 16;
/** A puzzle code anywhere in the pasted text: a whole link, or the code alone. */
const PUZZLE_CODE = /[2-8]x[2-8]\.[\w-]+/;

const RULE =
  'The rule: with an odd width, a board can be solved when the number of inversions (pairs of ' +
  'tiles in the wrong order, read row by row) is even. With an even width, the inversions plus ' +
  "the blank's row counted from the bottom must be odd.";

const create = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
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

/**
 * The Lab, the main idea of the 2022 game as a mode of its own: arrange any board by swapping two
 * cells, or open a puzzle link, and see whether it can be solved, worked through by the rule.
 * Unlike the game, it takes unsolvable and solved boards: they are what there is to explain.
 */
export function createLabDialog(actions: LabActions): LabDialogView {
  const element = create('dialog', 'dialog lab');
  element.setAttribute('aria-labelledby', 'lab-title');
  const title = create('h2', 'dialog-title', 'Lab');
  title.id = 'lab-title';
  const intro = create(
    'p',
    'dialog-note',
    'Swap any two cells, the blank too, or open a puzzle link, to see whether the board can be solved.',
  );

  const sizeLabel = create('label', 'size', 'Size ');
  const size = create('select', 'select');
  for (const n of SIZES) {
    const option = create('option', '', `${String(n)}×${String(n)}`);
    option.value = String(n);
    size.append(option);
  }
  sizeLabel.append(size);

  const grid = create('div', 'lab-board');
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', 'Board');

  const linkForm = create('form', 'lab-link');
  const linkLabel = create('label', '', 'Puzzle link ');
  const link = create('input');
  link.type = 'text';
  link.autocomplete = 'off';
  link.spellcheck = false;
  linkLabel.append(link);
  const open = create('button', 'button', 'Open');
  linkForm.append(linkLabel, open);

  // Live: a screen reader hears the verdict after every swap, as a sighted player sees it.
  const verdict = create('p', 'dialog-note');
  verdict.setAttribute('role', 'status');
  const rule = create('p', 'dialog-note', RULE);
  const solution = create('p', 'dialog-note lab-solution');
  solution.setAttribute('role', 'status');

  let board: PuzzleState = createSolved(4);
  let selected: number | undefined;

  const playable = (): boolean => explainSolvability(board).solvable && !isSolved(board);
  const solve = button('Find the shortest solution', () => {
    const asked = board;
    solution.textContent = 'Searching…';
    void actions.solve(asked).then((moves) => {
      if (board !== asked) return;
      solution.textContent =
        moves === undefined
          ? 'No shortest solution was found in time.'
          : `Shortest solution, ${String(moves.length)} ${moves.length === 1 ? 'move' : 'moves'}: ${moves.join(', ')}.`;
    });
  });
  const play = button('Play this board', () => {
    element.close();
    actions.play(board);
  });

  const form = create('form', 'dialog-actions');
  form.method = 'dialog';
  const close = create('button', 'button', 'Close');
  form.append(solve, play, close);

  element.append(title, intro, sizeLabel, grid, linkForm, verdict, rule, solution, form);

  /** Draws the board and everything that depends on it; `focusCell` keeps focus on a swap. */
  const render = (focusCell?: number): void => {
    grid.style.setProperty('--rows', String(board.rows));
    grid.style.setProperty('--cols', String(board.cols));
    const cells = board.tiles.map((tile, cell) => {
      const place = `row ${String(Math.floor(cell / board.cols) + 1)}, column ${String((cell % board.cols) + 1)}`;
      const node = button(tile === 0 ? '' : String(tile), () => {
        pick(cell);
      });
      node.className = tile === 0 ? 'tile is-blank' : 'tile';
      node.setAttribute('aria-label', `${tile === 0 ? 'Blank' : String(tile)}, ${place}`);
      node.setAttribute('aria-pressed', String(cell === selected));
      return node;
    });
    grid.replaceChildren(...cells);
    if (focusCell !== undefined) cells[focusCell]?.focus();
    if (board.rows === board.cols) size.value = String(board.rows);
    const solved = isSolved(board);
    verdict.textContent = `${explainBoard(explainSolvability(board))}${solved ? ' It is already solved.' : ''}`;
    solution.textContent = '';
    solve.hidden = !playable() || board.tiles.length > MAX_OPTIMAL_CELLS;
    play.hidden = !playable();
  };

  /** The first click selects a cell, the second swaps it with the first. */
  const pick = (cell: number): void => {
    if (selected === undefined) {
      selected = cell;
    } else {
      board = swapCells(board, selected, cell);
      selected = undefined;
    }
    render(cell);
  };

  const load = (next: PuzzleState): void => {
    board = next;
    selected = undefined;
    render();
  };

  size.addEventListener('change', () => {
    load(createSolved(Number(size.value)));
  });

  linkForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const code = PUZZLE_CODE.exec(link.value)?.[0];
    const result = code === undefined ? undefined : decodePuzzle(code);
    if (result === undefined || !('state' in result)) {
      verdict.textContent = 'This is not a puzzle link.';
      return;
    }
    load(result.state);
  });

  return {
    element,
    show(start) {
      link.value = '';
      load(start);
      element.showModal();
    },
  };
}
