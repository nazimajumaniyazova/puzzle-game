import type { Direction } from '../core/index';

export type Command =
  | { readonly type: 'slide'; readonly direction: Direction }
  | { readonly type: 'undo' }
  | { readonly type: 'redo' }
  | { readonly type: 'hint' };

/** The fields of a KeyboardEvent that decide the command; a plain object in tests. */
export interface KeyPress {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
}

// The arrow or letter names the direction the tile travels.
const SLIDE_KEYS: Readonly<Record<string, Direction>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  a: 'left',
  s: 'down',
  d: 'right',
};

/**
 * The game command for a key press, or null to leave the key to the browser. Slides take no
 * modifiers, so shortcuts like Ctrl+W or Alt+ArrowLeft still work. Undo is Ctrl+Z (Cmd+Z on a
 * Mac); redo is Ctrl+Shift+Z, Cmd+Shift+Z or Ctrl+Y; H asks for a hint.
 */
export function keyCommand(press: KeyPress): Command | null {
  const key = press.key.toLowerCase();
  if (press.altKey) return null;
  if (press.ctrlKey || press.metaKey) {
    if (key === 'z') return { type: press.shiftKey ? 'redo' : 'undo' };
    if (key === 'y' && press.ctrlKey && !press.shiftKey) return { type: 'redo' };
    return null;
  }
  // Letters in either case, so WASD and H also work with Caps Lock or Shift.
  if (key === 'h') return { type: 'hint' };
  const direction = SLIDE_KEYS[press.key] ?? SLIDE_KEYS[key];
  return direction === undefined ? null : { type: 'slide', direction };
}

/**
 * The direction of a swipe from its drag (dx, dy) in pixels, or null for a drag shorter than
 * `threshold` or with no main axis. The finger pushes the tile, so dragging right slides right.
 */
export function swipeDirection(dx: number, dy: number, threshold: number): Direction | null {
  const x = Math.abs(dx);
  const y = Math.abs(dy);
  if (Math.max(x, y) < threshold || x === y) return null;
  if (x > y) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}
