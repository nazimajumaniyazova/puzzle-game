import type { DecodeError, SolvabilityExplanation } from '../core/index';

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

interface DailyWin {
  readonly day: string;
  readonly timeMs: number;
  readonly moves: number;
  /** Unknown while the solver is still searching, or if it gave up. */
  readonly optimum?: number;
  readonly assisted: boolean;
}

/** A daily result to share, such as "Daily 2026-12-01: 1:23, 87 moves (optimal 52)". */
export function dailyResult({ day, timeMs, moves, optimum, assisted }: DailyWin): string {
  const count = `${String(moves)} ${moves === 1 ? 'move' : 'moves'}`;
  const best = optimum === undefined ? '' : ` (optimal ${String(optimum)})`;
  return `Daily ${day}: ${formatTime(timeMs)}, ${count}${best}${assisted ? ', with help' : ''}`;
}

/** The line under the controls during a daily game: its day, and when the next one comes. */
export function dailyStatus(gameDay: string, today: string, msLeft: number): string {
  const next = gameDay === today ? `The next one in ${formatTime(msLeft)}.` : 'A new one is ready.';
  return `Daily puzzle of ${gameDay}. ${next}`;
}

/** The line over the records: games solved, and the run of days with the daily puzzle solved. */
export function progressLine(solved: number, streakDays: number): string {
  return `${String(solved)} solved · ${String(streakDays)}-day daily streak`;
}

const parity = (n: number): string => (n % 2 === 0 ? 'even' : 'odd');

/**
 * The solvability rule worked through for one board, in the Lab, such as "41 inversions, the blank
 * is in row 2 from the bottom, the width is even: 41 + 2 = 43, odd: solvable."
 */
export function explainBoard(explanation: SolvabilityExplanation): string {
  const { inversions, solvable } = explanation;
  const count = `${String(inversions)} ${inversions === 1 ? 'inversion' : 'inversions'}`;
  const verdict = solvable ? 'solvable' : 'not solvable';
  if (explanation.rule === 'odd-width') {
    return `${count}, the width is odd: ${String(inversions)} is ${parity(inversions)}: ${verdict}.`;
  }
  const row = explanation.blankRowFromBottom;
  const sum = inversions + row;
  return (
    `${count}, the blank is in row ${String(row)} from the bottom, the width is even: ` +
    `${String(inversions)} + ${String(row)} = ${String(sum)}, ${parity(sum)}: ${verdict}.`
  );
}
