import { describe, expect, it } from 'vitest';

import { formatTime, linkErrorNotice } from './format';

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
