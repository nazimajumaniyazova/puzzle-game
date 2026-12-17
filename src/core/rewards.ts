import { utcDay } from './daily';
import type { Records } from './records';

const DAY_MS = 86_400_000;

/**
 * Stars for a win against the optimum: three for an optimal solution, two for one within half as
 * many moves again, one for any other.
 */
export function stars(moves: number, optimum: number): 1 | 2 | 3 {
  if (moves <= optimum) return 3;
  return moves <= optimum * 1.5 ? 2 : 1;
}

/** Games solved without help, in every mode and on every size. */
export function solvedCount(records: Records): number {
  return (
    Object.values(records)
      .flatMap((sizes) => Object.values(sizes))
      // Partial types every value as possibly undefined; no saved size ever is.
      .filter((stats) => stats !== undefined)
      .reduce((total, stats) => total + stats.solved, 0)
  );
}

/** Days in a row on which the daily puzzle of that day was solved, up to `day`. */
export interface Streak {
  readonly day: string;
  readonly days: number;
}

/**
 * The streak after a win on the daily puzzle of `day`, at the epoch time `now`. Only today's puzzle
 * counts, once: an old daily puzzle can be opened from a link at any time.
 */
export function extendStreak(
  streak: Streak | undefined,
  day: string,
  now: number,
): Streak | undefined {
  if (day !== utcDay(now) || streak?.day === day) return streak;
  const before = streak?.day === utcDay(now - DAY_MS) ? streak.days : 0;
  return { day, days: before + 1 };
}

/** The streak to show at `now`: it lasts until a whole day passes without the daily puzzle. */
export function currentStreak(streak: Streak | undefined, now: number): number {
  if (streak === undefined) return 0;
  const recent = streak.day === utcDay(now) || streak.day === utcDay(now - DAY_MS);
  return recent ? streak.days : 0;
}
