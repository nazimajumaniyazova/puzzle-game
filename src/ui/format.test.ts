import { describe, expect, it } from 'vitest';

import { dailyResult, dailyStatus, formatTime, linkErrorNotice } from './format';

describe('formatTime', () => {
  it.each([
    [0, '0:00'],
    [999, '0:00'],
    [59_999, '0:59'],
    [60_000, '1:00'],
    [605_000, '10:05'],
    [3_599_999, '59:59'],
    [3_600_000, '1:00:00'],
    [3_725_000, '1:02:05'],
  ])('shows %i ms as %s', (ms, text) => {
    expect(formatTime(ms)).toBe(text);
  });
});

describe('linkErrorNotice', () => {
  it.each([
    ['format', 'This puzzle link is broken, so a new game has started.'],
    ['tiles', 'This puzzle link is broken, so a new game has started.'],
    ['unsolvable', 'The board in this puzzle link cannot be solved, so a new game has started.'],
    ['solved', 'The board in this puzzle link is already solved, so a new game has started.'],
  ] as const)('says why a link with a %s error was not played', (error, text) => {
    expect(linkErrorNotice(error)).toBe(text);
  });
});

describe('dailyResult', () => {
  const won = { day: '2026-12-01', timeMs: 83_400, moves: 87, assisted: false };

  it('names the day, the time, the moves and the optimum', () => {
    expect(dailyResult({ ...won, optimum: 52 })).toBe(
      'Daily 2026-12-01: 1:23, 87 moves (optimal 52)',
    );
  });

  it('leaves out an optimum that is not known yet', () => {
    expect(dailyResult(won)).toBe('Daily 2026-12-01: 1:23, 87 moves');
  });

  // A result shared with friends should not pass the solver's game off as the player's.
  it('says when the game had help', () => {
    expect(dailyResult({ ...won, moves: 1, optimum: 1, assisted: true })).toBe(
      'Daily 2026-12-01: 1:23, 1 move (optimal 1), with help',
    );
  });
});

describe('dailyStatus', () => {
  it('counts down to the next daily puzzle on the same day', () => {
    expect(dailyStatus('2026-12-01', '2026-12-01', 35_412_000)).toBe(
      'Daily puzzle of 2026-12-01. The next one in 9:50:12.',
    );
  });

  it('says when a new one is ready, if the game is from an earlier day', () => {
    expect(dailyStatus('2026-12-01', '2026-12-02', 86_000_000)).toBe(
      'Daily puzzle of 2026-12-01. A new one is ready.',
    );
  });
});
