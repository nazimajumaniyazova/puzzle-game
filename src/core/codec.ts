import { isSolved, isValid } from './puzzle';
import { isSolvable } from './solvability';
import type { PuzzleState } from './types';

/**
 * The base64url alphabet. Tiles are 0..63 on boards up to 8×8, so each tile is exactly one
 * character: short, URL-safe links with no padding and no bit packing.
 */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** `<rows>x<cols>.<one character per tile>`, sizes 2..8. */
const FORMAT = /^([2-8])x([2-8])\.([A-Za-z0-9_-]+)$/;

/** Why a text is not a playable board, for a clear message to the player. */
export type DecodeError =
  /** Not `<rows>x<cols>.<tiles>` with sizes 2..8 and base64url characters. */
  | 'format'
  /** The tiles are not a permutation of 0..rows*cols-1. */
  | 'tiles'
  | 'unsolvable'
  /** Valid, but there is nothing to play. */
  | 'solved';

/**
 * A board that is not playable still comes back when it is a board at all, so the Lab can explain
 * why it was refused.
 */
export type DecodeResult =
  | { readonly ok: true; readonly state: PuzzleState }
  | { readonly ok: false; readonly error: 'format' | 'tiles' }
  | { readonly ok: false; readonly error: 'unsolvable' | 'solved'; readonly state: PuzzleState };

/** Writes a board as text for links and saves, for example `3x3.BCDEFGHIA` for the solved 3×3. */
export function encodePuzzle(state: PuzzleState): string {
  const tiles = state.tiles.map((tile) => ALPHABET.charAt(tile)).join('');
  return `${String(state.rows)}x${String(state.cols)}.${tiles}`;
}

/**
 * Reads a board written by `encodePuzzle`. The text comes from outside (a link someone shared, a
 * save), so a bad one is an expected failure: it returns an error and never throws. Only playable
 * boards are accepted: valid, solvable and not already solved.
 */
export function decodePuzzle(text: string): DecodeResult {
  const match = FORMAT.exec(text);
  if (match === null) return { ok: false, error: 'format' };
  const [, rows, cols, body = ''] = match;
  const state = {
    rows: Number(rows),
    cols: Number(cols),
    // The format allows only base64url characters, so per-character reading is safe.
    tiles: Array.from(body, (char) => ALPHABET.indexOf(char)),
  };
  if (!isValid(state)) return { ok: false, error: 'tiles' };
  if (!isSolvable(state)) return { ok: false, error: 'unsolvable', state };
  if (isSolved(state)) return { ok: false, error: 'solved', state };
  return { ok: true, state };
}
