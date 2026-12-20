import type { Records } from '../core/index';
import { formatTime, progressLine } from './format';

export interface RecordsDialogView {
  readonly element: HTMLDialogElement;
  /** Shows the records under the number of games solved and the daily streak in days. */
  show(records: Records, progress: { readonly solved: number; readonly streakDays: number }): void;
}

const MODES = [
  ['classic', 'Classic'],
  ['daily', 'Daily puzzle'],
] as const;

const create = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = '',
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};

/** `4x4` as [4, 4], to sort sizes by rows, then columns. */
const dimensions = (key: string): readonly number[] => key.split('x').map(Number);

const bySize = (a: string, b: string): number => {
  const [rowsA = 0, colsA = 0] = dimensions(a);
  const [rowsB = 0, colsB = 0] = dimensions(b);
  return rowsA - rowsB || colsA - colsB;
};

/** One mode as a table: a row per size, which screen readers read with its column headers. */
function modeTable(name: string, sizes: NonNullable<Records['classic']>): HTMLTableElement {
  const table = create('table');
  table.className = 'records-table';
  table.append(create('caption', name));
  const head = create('tr');
  for (const label of ['Size', 'Best time', 'Fewest moves', 'Solved']) {
    const cell = create('th', label);
    cell.scope = 'col';
    head.append(cell);
  }
  table.createTHead().append(head);
  const body = table.createTBody();
  for (const key of Object.keys(sizes).sort(bySize)) {
    const stats = sizes[key];
    if (stats === undefined) continue;
    const row = body.insertRow();
    const size = create('th', key.replace('x', '×'));
    size.scope = 'row';
    row.append(
      size,
      create('td', formatTime(stats.timeMs)),
      create('td', String(stats.moves)),
      create('td', String(stats.solved)),
    );
  }
  return table;
}

/**
 * Personal records by mode and size, on a native modal `<dialog>` like the win screen. It is
 * rebuilt on each opening, so it always shows the records as they are.
 */
export function createRecordsDialog(): RecordsDialogView {
  const element = create('dialog');
  element.className = 'dialog';
  element.setAttribute('aria-labelledby', 'records-title');

  const title = create('h2', 'Best results');
  title.id = 'records-title';
  title.className = 'dialog-title';
  const content = create('div');
  const note = create('p', 'Only games solved without a hint or Solve for me count.');
  note.className = 'dialog-note';

  const form = create('form');
  form.method = 'dialog';
  form.className = 'dialog-actions';
  const close = create('button', 'Close');
  close.className = 'button';
  form.append(close);

  element.append(title, content, note, form);

  return {
    element,
    show(records, { solved, streakDays }) {
      const tables = MODES.flatMap(([mode, name]) => {
        const sizes = records[mode];
        return sizes === undefined || Object.keys(sizes).length === 0
          ? []
          : [modeTable(name, sizes)];
      });
      content.replaceChildren(
        create('p', progressLine(solved, streakDays)),
        ...(tables.length > 0 ? tables : [create('p', 'No records yet.')]),
      );
      // Set on opening, not when built: an element that has autofocus when it joins the page is
      // focused at once, which a frame from another site refuses with a console error.
      close.autofocus = true;
      element.showModal();
    },
  };
}
