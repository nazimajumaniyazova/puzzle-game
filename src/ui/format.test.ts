import { test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import { anyBoard } from '../../test/arbitraries';
import { explainSolvability, isSolvable } from '../core/index';
import {
  dailyResult,
  dailyStatus,
  explainBoard,
  formatTime,
  linkErrorNotice,
  progressLine,
} from './format';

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

describe('progressLine', () => {
  it('counts the games solved and the days of the streak', () => {
    expect(progressLine(12, 3)).toBe('12 solved · 3-day daily streak');
    expect(progressLine(0, 0)).toBe('0 solved · 0-day daily streak');
  });
});

describe('explainBoard', () => {
  it.each([
    [
      'an even width',
      { rule: 'even-width', inversions: 41, blankRowFromBottom: 2, solvable: true },
      '41 inversions, the blank is in row 2 from the bottom, the width is even: 41 + 2 = 43, odd: solvable.',
    ],
    [
      'an even width, unsolvable',
      { rule: 'even-width', inversions: 1, blankRowFromBottom: 1, solvable: false },
      '1 inversion, the blank is in row 1 from the bottom, the width is even: 1 + 1 = 2, even: not solvable.',
    ],
    [
      'an odd width',
      { rule: 'odd-width', inversions: 12, solvable: true },
      '12 inversions, the width is odd: 12 is even: solvable.',
    ],
    [
      'an odd width, unsolvable',
      { rule: 'odd-width', inversions: 7, solvable: false },
      '7 inversions, the width is odd: 7 is odd: not solvable.',
    ] as const,
  ] as const)('explains %s', (_, explanation, text) => {
    expect(explainBoard(explanation)).toBe(text);
  });

  // Plan, stage 5, item 6: the words a player reads must never disagree with the rule itself.
  test.prop([anyBoard])('agrees with isSolvable on every board', (board) => {
    const text = explainBoard(explainSolvability(board));
    expect(text.endsWith(': solvable.')).toBe(isSolvable(board));
    expect(text.endsWith(': not solvable.')).toBe(!isSolvable(board));
  });

  // Only an even width has a sum to show.
  const evenWidth = anyBoard.filter((board) => board.cols % 2 === 0);

  test.prop([evenWidth])('shows sums that add up', (board) => {
    const sum = /(\d+) \+ (\d+) = (\d+)/.exec(explainBoard(explainSolvability(board)));
    expect(sum).not.toBeNull();
    const [, a = '', b = '', total = ''] = sum ?? [];
    expect(Number(a) + Number(b)).toBe(Number(total));
  });
});
