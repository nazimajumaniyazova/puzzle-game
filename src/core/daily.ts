import { createRng } from './rng';
import { createShuffled } from './shuffle';
import type { PuzzleState } from './types';

/** Epoch time counts no leap seconds and UTC has no daylight saving: every day is this long. */
const DAY_MS = 86_400_000;

const pad = (value: number, length: number): string => String(value).padStart(length, '0');

/**
 * The UTC date of an epoch time as YYYY-MM-DD, so the daily puzzle changes at the same moment for
 * every player, wherever they are. The core does not read `Date`, so this is the arithmetic of
 * Howard Hinnant's `civil_from_days`: days are counted from 0000-03-01 in 400-year eras, which
 * puts the leap day at the end of each year. Meant for years 1970 to 9999.
 */
export function utcDay(epochMs: number): string {
  const days = Math.floor(epochMs / DAY_MS) + 719_468;
  const era = Math.floor(days / 146_097);
  const dayOfEra = days - era * 146_097;
  const yearOfEra = Math.floor(
    (dayOfEra -
      Math.floor(dayOfEra / 1460) +
      Math.floor(dayOfEra / 36_524) -
      Math.floor(dayOfEra / 146_096)) /
      365,
  );
  const dayOfYear =
    dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  // Months from March: 0 is March, 11 is February.
  const shiftedMonth = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * shiftedMonth + 2) / 5) + 1;
  const month = shiftedMonth < 10 ? shiftedMonth + 3 : shiftedMonth - 9;
  const year = era * 400 + yearOfEra + (month <= 2 ? 1 : 0);
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/** Time from an epoch time to the next midnight UTC, when the next daily puzzle starts: 1..DAY_MS. */
export function msUntilNextDay(epochMs: number): number {
  return DAY_MS - (((epochMs % DAY_MS) + DAY_MS) % DAY_MS);
}

/**
 * The daily puzzle: a 4×4 board drawn from the seed "daily:" + the UTC date, the same on every
 * device. The seed text, like the generator (ADR-0002), must never change: a result shared
 * yesterday would no longer match its board.
 */
export function dailyPuzzle(day: string): PuzzleState {
  return createShuffled(4, 4, createRng(`daily:${day}`));
}
