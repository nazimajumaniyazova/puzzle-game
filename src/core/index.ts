/**
 * Public API of the core: pure game logic with no DOM, timers, global randomness or clock.
 */
export { createSolved, isSolved, isValid, movableTiles, move, slide } from './puzzle';
export type { SolvabilityExplanation } from './solvability';
export { countInversions, explainSolvability, isSolvable } from './solvability';
export type { Direction, PuzzleState, Tile } from './types';
