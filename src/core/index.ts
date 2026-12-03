/**
 * Public API of the core: pure game logic with no DOM, timers, global randomness or clock.
 */
export type { GameAction, GameMode, GameState, GameStatus } from './game';
export { createGame, elapsedMs, gameReducer } from './game';
export {
  createSolved,
  isSolved,
  isValid,
  manhattanDistance,
  movableTiles,
  move,
  slide,
} from './puzzle';
export type { Rng } from './rng';
export { createRng } from './rng';
export { createShuffled } from './shuffle';
export type { SolvabilityExplanation } from './solvability';
export { countInversions, explainSolvability, isSolvable } from './solvability';
export type { Direction, PuzzleState, Tile } from './types';
