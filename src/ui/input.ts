import type { Tile } from '../core/index';
import type { Command } from './input-map';
import { keyCommand, swipeDirection } from './input-map';

export interface InputHandlers {
  /** A click, tap, Enter or Space on a tile: it moves with the tiles between it and the blank. */
  move(tile: Tile): void;
  /** A slide from an arrow, WASD or a swipe, or undo and redo from their shortcuts. */
  command(command: Command): void;
}

/** A drag shorter than this is a tap, not a swipe. */
const SWIPE_PX = 24;

/**
 * Connects clicks, keys and swipes to the game. Tiles are buttons, so Enter and Space click them
 * with no extra code. Returns a function that disconnects everything.
 */
export function bindInput(board: HTMLElement, handlers: InputHandlers): () => void {
  let start: { readonly id: number; readonly x: number; readonly y: number } | undefined;
  // A swipe that starts and ends on different tiles may still fire a click; that click is not a move.
  let swiped = false;

  const onClick = (event: MouseEvent): void => {
    // detail is 0 for a click from Enter or Space, which never follows a swipe.
    if (swiped && event.detail !== 0) {
      swiped = false;
      return;
    }
    const tile = event.target instanceof Element ? event.target.closest('.tile') : null;
    if (tile instanceof HTMLElement && tile.dataset['tile'] !== undefined) {
      handlers.move(Number(tile.dataset['tile']));
    }
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (!event.isPrimary) return;
    start = { id: event.pointerId, x: event.clientX, y: event.clientY };
    swiped = false;
  };

  // On the document, so a swipe that ends outside the board still counts.
  const onPointerUp = (event: PointerEvent): void => {
    if (start?.id !== event.pointerId) return;
    const direction = swipeDirection(event.clientX - start.x, event.clientY - start.y, SWIPE_PX);
    start = undefined;
    if (direction === null) return;
    swiped = true;
    handlers.command({ type: 'slide', direction });
  };

  const onPointerCancel = (): void => {
    start = undefined;
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    // Form controls keep their keys: arrows change the Size select.
    if (event.defaultPrevented || event.target instanceof HTMLSelectElement) return;
    const command = keyCommand(event);
    if (command === null) return;
    event.preventDefault();
    handlers.command(command);
  };

  board.addEventListener('click', onClick);
  board.addEventListener('pointerdown', onPointerDown);
  document.addEventListener('pointerup', onPointerUp);
  document.addEventListener('pointercancel', onPointerCancel);
  document.addEventListener('keydown', onKeyDown);
  return () => {
    board.removeEventListener('click', onClick);
    board.removeEventListener('pointerdown', onPointerDown);
    document.removeEventListener('pointerup', onPointerUp);
    document.removeEventListener('pointercancel', onPointerCancel);
    document.removeEventListener('keydown', onKeyDown);
  };
}
