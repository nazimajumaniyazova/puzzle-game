import { fc, test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import type { Tile } from '../core/index';
import { createSolved, move, slide } from '../core/index';
import type { DomMove } from './board-plan';
import { flipOffset, planDomMoves, tileLabel } from './board-plan';

/** Applies the moves the way `insertBefore` would, to an array standing for the board's children. */
const apply = (children: readonly Tile[], moves: readonly DomMove[]): readonly Tile[] =>
  moves.reduce<readonly Tile[]>((order, { tile, before }) => {
    const rest = order.filter((t) => t !== tile);
    const at = before === null ? rest.length : rest.indexOf(before);
    return [...rest.slice(0, at), tile, ...rest.slice(at)];
  }, children);

/** A random order of the tiles of an n-cell board. */
const perm = (n: number): fc.Arbitrary<readonly Tile[]> =>
  fc.shuffledSubarray(
    Array.from({ length: n }, (_, i) => i),
    { minLength: n, maxLength: n },
  );

describe('planDomMoves', () => {
  it('moves nothing when the order is the same', () => {
    expect(planDomMoves([1, 2, 0], [1, 2, 0])).toEqual([]);
  });

  // A row shift moves several tiles one cell each; moving the blank alone gives the same order.
  it('moves only the blank for a shift along a row', () => {
    const before = createSolved(4);
    const after = move(before, 13);
    expect(after.tiles.slice(12)).toEqual([0, 13, 14, 15]);
    expect(planDomMoves(before.tiles, after.tiles)).toEqual([{ tile: 0, before: 13 }]);
  });

  it('moves the tile and the blank for a step along a column', () => {
    const before = createSolved(4);
    const after = slide(before, 'down');
    expect(planDomMoves(before.tiles, after.tiles)).toHaveLength(2);
    expect(apply(before.tiles, planDomMoves(before.tiles, after.tiles))).toEqual(after.tiles);
  });

  test.prop([fc.integer({ min: 2, max: 8 }).chain((n) => fc.tuple(perm(n * n), perm(n * n)))])(
    'turns any order into any other',
    ([current, next]) => {
      expect(apply(current, planDomMoves(current, next))).toEqual(next);
    },
  );

  // Nodes that stay put keep focus and need no layout work, so the plan should move as few as it can.
  test.prop([fc.integer({ min: 2, max: 8 }).chain((n) => perm(n * n))])(
    'moves one node when one tile is taken out and put back elsewhere',
    (current) => {
      const [first, ...rest] = current;
      if (first === undefined) return;
      const next = [...rest.slice(0, rest.length - 1), first, ...rest.slice(rest.length - 1)];
      expect(planDomMoves(current, next).length).toBeLessThanOrEqual(1);
    },
  );
});

describe('flipOffset', () => {
  it('is the distance from the new place back to the old one', () => {
    expect(flipOffset({ left: 10, top: 20 }, { left: 70, top: 20 })).toEqual({ x: -60, y: 0 });
  });
});

describe('tileLabel', () => {
  // The visible number comes first in the accessible name (WCAG 2.5.3, label in name).
  it('names the tile by its number and its place, counted from 1', () => {
    expect(tileLabel(5, 6, 4)).toBe('5, row 2, column 3');
    expect(tileLabel(15, 0, 4)).toBe('15, row 1, column 1');
  });
});
