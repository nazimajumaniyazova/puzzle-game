/**
 * Public API of the core: pure game logic with no DOM, timers, global randomness or clock.
 */
export type { DecodeError, DecodeResult } from './codec';
export { decodePuzzle, encodePuzzle } from './codec';
export { dailyPuzzle, msUntilNextDay, utcDay } from './daily';
export type { GameAction, GameMode, GameState } from './game';
export { createGame, elapsedMs, gameReducer } from './game';
export {
  createSolved,
  isSolved,
  isValid,
  manhattanDistance,
  movableTiles,
  move,
  slide,
  swapCells,
} from './puzzle';
export type { Records, WinResult } from './records';
export { bestMoves, recordsFromSave, recordsToSave, recordWin } from './records';
export type { Streak } from './rewards';
export { currentStreak, extendStreak, solvedCount, stars } from './rewards';
export type { Rng } from './rng';
export { createRng } from './rng';
export type { LoadResult } from './save';
export { fromSave, toSave } from './save';
export { createShuffled } from './shuffle';
export type { SolvabilityExplanation } from './solvability';
export { countInversions, explainSolvability, isSolvable } from './solvability';
export type { Direction, PuzzleState, Tile } from './types';
