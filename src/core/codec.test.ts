import { fc, test } from '@fast-check/vitest';
import { describe, expect, it } from 'vitest';

import { anyBoard, reachableBoard } from '../../test/arbitraries';
import {
  createRng,
  createShuffled,
  createSolved,
  decodePuzzle,
  encodePuzzle,
  isSolvable,
  isSolved,
  isValid,
} from './index';

describe('encodePuzzle', () => {
  it('writes the size and one base64url character per tile', () => {
    expect(encodePuzzle(createSolved(3))).toBe('3x3.BCDEFGHIA');
    expect(encodePuzzle(createSolved(2, 4))).toBe('2x4.BCDEFGHA');
  });

  it('uses the whole alphabet on an 8×8 board', () => {
    expect(encodePuzzle(createSolved(8))).toBe(
      '8x8.BCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_A',
    );
  });
});

describe('decodePuzzle', () => {
  it('reads a board back', () => {
    expect(decodePuzzle('2x2.BCAD')).toEqual({
      ok: true,
      state: { rows: 2, cols: 2, tiles: [1, 2, 0, 3] },
    });
  });

  it.each([
    ['an empty string', '', 'format'],
    ['a size out of range', '9x2.ABCDEFGHIJKLMNOPQR', 'format'],
    ['a missing separator', '2x2BCAD', 'format'],
    ['a character outside base64url', '2x2.BC+D', 'format'],
    ['too few tiles', '2x2.BCA', 'tiles'],
    ['a repeated tile', '2x2.BBAD', 'tiles'],
    ['a tile too large for the board', '2x2.BCAE', 'tiles'],
  ])('rejects %s', (_, text, error) => {
    expect(decodePuzzle(text)).toEqual({ ok: false, error });
  });

  // The Lab explains such boards, so it needs the board along with the reason.
  it.each([
    ['an unsolvable board', '2x2.CBDA', 'unsolvable', [2, 1, 3, 0]],
    ['the solved board', '2x2.BCDA', 'solved', [1, 2, 3, 0]],
  ])('rejects %s but keeps it', (_, text, error, tiles) => {
    expect(decodePuzzle(text)).toEqual({ ok: false, error, state: { rows: 2, cols: 2, tiles } });
  });
});

describe('properties', () => {
  // Property 8, round trip: every board a player can get survives a link.
  const size = fc.integer({ min: 2, max: 8 });

  test.prop([size, size, fc.string()])('every shuffled board round-trips', (rows, cols, seed) => {
    const state = createShuffled(rows, cols, createRng(seed));
    expect(decodePuzzle(encodePuzzle(state))).toEqual({ ok: true, state });
  });

  test.prop([reachableBoard])('every reachable unsolved board round-trips', (state) => {
    fc.pre(!isSolved(state));
    expect(decodePuzzle(encodePuzzle(state))).toEqual({ ok: true, state });
  });

  test.prop([anyBoard])('unsolvable boards are rejected', (state) => {
    fc.pre(!isSolvable(state));
    expect(decodePuzzle(encodePuzzle(state))).toEqual({ ok: false, error: 'unsolvable', state });
  });

  // Links come from outside: whatever the text, decoding returns a result and never throws, and
  // an accepted board is always playable.
  const linkLike = fc
    .tuple(fc.integer({ min: 0, max: 10 }), fc.integer({ min: 0, max: 10 }), fc.string())
    .map(([rows, cols, body]) => `${String(rows)}x${String(cols)}.${body}`);

  test.prop([fc.oneof(fc.string(), linkLike, fc.base64String())])(
    'any text decodes to a playable board or an error',
    (text) => {
      const result = decodePuzzle(text);
      if (result.ok) {
        expect(isValid(result.state) && isSolvable(result.state)).toBe(true);
        expect(isSolved(result.state)).toBe(false);
      } else {
        expect(['format', 'tiles', 'unsolvable', 'solved']).toContain(result.error);
      }
    },
  );
});
