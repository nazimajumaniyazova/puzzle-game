import type { PuzzleState, Tile } from '../core/index';
import { movableTiles } from '../core/index';
import { flipOffset, planDomMoves, tileLabel } from './board-plan';

const MOVE_MS = 120;
const MOVE_EASING = 'cubic-bezier(0.2, 0, 0, 1)';

// moveBefore() moves a node without removing it, so it keeps focus; where it is missing,
// insertBefore() is used and focus is put back by hand.
const canMoveBefore = 'moveBefore' in Element.prototype;

export interface BoardView {
  readonly element: HTMLElement;
  /** Shows `board`, animating the tiles that changed cells. Resolves when every tile has landed. */
  render(board: PuzzleState): Promise<void>;
  /** Focuses the first tile, for when focus was elsewhere (for example, in a closed dialog). */
  focus(): void;
  /** Marks the tile a hint names, or clears the mark. */
  showHint(tile: Tile | undefined): void;
  /**
   * Cuts a loaded picture across the tiles, or goes back to plain numbered tiles. `numbers` says
   * whether the tiles still show their numbers on top.
   */
  showPicture(url: string | undefined, numbers: boolean): void;
  /** Lays the whole picture over the board, or takes it away. */
  peek(on: boolean): void;
}

/**
 * The board as a CSS Grid of buttons in board order, so Tab and screen readers follow the tiles'
 * places on screen (ADR-0003). A change moves only the nodes that need it and animates the tiles
 * with FLIP: read where they are, move the nodes, read where they landed, then play the difference
 * back to zero. A new move cancels a tile's running animation and starts from where it is.
 */
export function createBoardView(): BoardView {
  const element = document.createElement('div');
  element.className = 'board';
  element.setAttribute('role', 'group');
  const nodes = new Map<Tile, HTMLElement>();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let shown: PuzzleState | undefined;

  const nodeOf = (tile: Tile): HTMLElement => {
    const node = nodes.get(tile);
    if (node === undefined) throw new Error(`No node for tile ${String(tile)}`);
    return node;
  };

  const build = (board: PuzzleState): void => {
    nodes.clear();
    for (const tile of board.tiles) {
      const node = document.createElement(tile === 0 ? 'div' : 'button');
      if (node instanceof HTMLButtonElement) {
        node.type = 'button';
        node.className = 'tile';
        node.dataset['tile'] = String(tile);
        node.textContent = String(tile);
        // The tile's cell on the solved board: the part of a picture it carries.
        node.style.setProperty('--x', String((tile - 1) % board.cols));
        node.style.setProperty('--y', String(Math.floor((tile - 1) / board.cols)));
      } else {
        node.className = 'blank';
        node.setAttribute('aria-hidden', 'true');
      }
      nodes.set(tile, node);
    }
    element.replaceChildren(...board.tiles.map(nodeOf));
    element.style.setProperty('--rows', String(board.rows));
    element.style.setProperty('--cols', String(board.cols));
    element.setAttribute('aria-label', `Board, ${String(board.rows)} by ${String(board.cols)}`);
  };

  const label = (board: PuzzleState): void => {
    const movable = new Set(movableTiles(board));
    board.tiles.forEach((tile, index) => {
      if (tile === 0) return;
      const node = nodeOf(tile);
      node.classList.toggle('correct', tile === index + 1);
      node.setAttribute('aria-label', tileLabel(tile, index, board.cols));
      node.setAttribute('aria-disabled', String(!movable.has(tile)));
    });
  };

  const reorder = (from: PuzzleState, to: PuzzleState): void => {
    const focused = document.activeElement;
    for (const { tile, before } of planDomMoves(from.tiles, to.tiles)) {
      const reference = before === null ? null : nodeOf(before);
      if (canMoveBefore) element.moveBefore(nodeOf(tile), reference);
      else element.insertBefore(nodeOf(tile), reference);
    }
    if (focused instanceof HTMLElement && focused !== document.activeElement) {
      focused.focus({ preventScroll: true });
    }
  };

  const render = (board: PuzzleState): Promise<void> => {
    const from = shown;
    shown = board;
    if (from?.rows !== board.rows || from.cols !== board.cols) {
      build(board);
      label(board);
      return Promise.resolve();
    }

    const moved = board.tiles.filter((tile, index) => tile !== 0 && from.tiles[index] !== tile);
    // All reads, then all writes, then one more read: the browser lays out once.
    const first = moved.map((tile) => nodeOf(tile).getBoundingClientRect());
    for (const tile of moved)
      for (const animation of nodeOf(tile).getAnimations()) animation.cancel();
    reorder(from, board);
    label(board);
    if (reducedMotion.matches) return Promise.resolve();

    const last = moved.map((tile) => nodeOf(tile).getBoundingClientRect());
    const animations = moved.map((tile, i) => {
      const { x, y } = flipOffset(first[i] ?? new DOMRect(), last[i] ?? new DOMRect());
      return nodeOf(tile).animate(
        [{ transform: `translate(${String(x)}px, ${String(y)}px)` }, { transform: 'none' }],
        { duration: MOVE_MS, easing: MOVE_EASING },
      );
    });
    // A cancelled animation rejects `finished`; the newer move that cancelled it takes over.
    return Promise.all(animations.map((a) => a.finished.catch(() => undefined))).then(
      () => undefined,
    );
  };

  const focus = (): void => {
    const first = shown?.tiles.find((tile) => tile !== 0);
    if (first !== undefined) nodeOf(first).focus();
  };

  let hinted: HTMLElement | undefined;
  const showHint = (tile: Tile | undefined): void => {
    hinted?.classList.remove('is-hinted');
    hinted = tile === undefined ? undefined : nodes.get(tile);
    hinted?.classList.add('is-hinted');
  };

  const showPicture = (url: string | undefined, numbers: boolean): void => {
    element.classList.toggle('has-picture', url !== undefined);
    element.classList.toggle('hides-numbers', url !== undefined && !numbers);
    // Absolute, because a url() inside a custom property resolves against the stylesheet.
    if (url === undefined) element.style.removeProperty('--picture');
    else element.style.setProperty('--picture', `url("${new URL(url, document.baseURI).href}")`);
  };

  const peek = (on: boolean): void => {
    element.classList.toggle('is-peeking', on);
  };

  return { element, render, focus, showHint, showPicture, peek };
}
