import type { DecodeError } from '../core/index';

const pad = (value: number): string => String(value).padStart(2, '0');

/** Play time as m:ss, or h:mm:ss from one hour; whole seconds, rounded down like a stopwatch. */
export function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = pad(seconds % 60);
  return hours > 0 ? `${String(hours)}:${pad(minutes)}:${rest}` : `${String(minutes)}:${rest}`;
}

/**
 * Why a puzzle link was not played. A link that is not a board at all is just "broken"; the
 * other two are boards, so the player learns what was wrong with them.
 */
export function linkErrorNotice(error: DecodeError): string {
  const reason = {
    format: 'This puzzle link is broken',
    tiles: 'This puzzle link is broken',
    unsolvable: 'The board in this puzzle link cannot be solved',
    solved: 'The board in this puzzle link is already solved',
  }[error];
  return `${reason}, so a new game has started.`;
}
