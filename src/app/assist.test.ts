import { describe, expect, it } from 'vitest';

import type { GameState, PuzzleState, Tile } from '../core/index';
import { createGame, createSolved, gameReducer, move, slide } from '../core/index';
import { createAssistant, HINT_BUDGET_MS, OPTIMUM_BUDGET_MS } from './assist';
import type { SolverAnswer } from './solver';

/** A stand-in for the solver client: records requests and answers them when the test says. */
const fakeSolver = () => {
  const requests: {
    readonly state: PuzzleState;
    readonly budgetMs: number;
    readonly waitForTables: boolean;
    readonly reply: (answer: SolverAnswer) => void;
  }[] = [];
  return {
    requests,
    solve(state: PuzzleState, options: { budgetMs: number; waitForTables: boolean }) {
      return new Promise<SolverAnswer>((reply) => {
        requests.push({ state, ...options, reply });
      });
    },
  };
};

/** Solved 4×4 with the blank moved three cells left: tiles 13, 14, 15 to go, in that order. */
const START = slide(slide(slide(createSolved(4), 'right'), 'right'), 'right');
const OPTIMUM: readonly Tile[] = [13, 14, 15];

const played = (game: GameState, tile: Tile): GameState =>
  gameReducer(game, { type: 'move', tile, now: 1000 });

describe('createAssistant', () => {
  it('asks nothing before the game is played', () => {
    const solver = fakeSolver();
    createAssistant(solver).observe(createGame(START, 'classic'));
    expect(solver.requests).toEqual([]);
  });

  it('asks once for the optimum of the starting board when play starts, waiting for the tables', () => {
    const solver = fakeSolver();
    const assistant = createAssistant(solver);
    const first = played(createGame(START, 'classic'), 13);
    assistant.observe(first);
    assistant.observe(played(first, 13));
    expect(solver.requests).toMatchObject([
      { state: START, budgetMs: OPTIMUM_BUDGET_MS, waitForTables: true },
    ]);
  });

  it('does not ask for an optimum on boards larger than 4×4', () => {
    const solver = fakeSolver();
    const big = slide(createSolved(5), 'right');
    createAssistant(solver).observe(played(createGame(big, 'classic'), 24));
    expect(solver.requests).toEqual([]);
  });

  it('takes hints along the optimum without asking the worker again', async () => {
    const solver = fakeSolver();
    const assistant = createAssistant(solver);
    const game = played(createGame(START, 'classic'), 13);
    assistant.observe(game);
    solver.requests[0]?.reply({ status: 'solved', moves: OPTIMUM, optimal: true });
    await Promise.resolve();
    await expect(assistant.hint(game)).resolves.toEqual({ tile: 14, optimal: true });
    expect(solver.requests).toHaveLength(1);
  });

  it('asks the worker for a hint off the known paths, then follows that solution', async () => {
    const solver = fakeSolver();
    const assistant = createAssistant(solver);
    // 9 moved down: off the optimum.
    const game = played(createGame(START, 'classic'), 9);
    const hint = assistant.hint(game);
    expect(solver.requests.at(-1)).toMatchObject({
      state: game.board,
      budgetMs: HINT_BUDGET_MS,
      waitForTables: false,
    });
    solver.requests.at(-1)?.reply({ status: 'solved', moves: [9, 13, 14, 15], optimal: false });
    await expect(hint).resolves.toEqual({ tile: 9, optimal: false });

    const asked = solver.requests.length;
    const next = { ...game, board: move(game.board, 9) };
    await expect(assistant.hint(next)).resolves.toEqual({ tile: 13, optimal: false });
    expect(solver.requests).toHaveLength(asked);
  });

  it('asks the worker when the board has left the optimum, and prefers the optimum again later', async () => {
    const solver = fakeSolver();
    const assistant = createAssistant(solver);
    const game = played(createGame(START, 'classic'), 9);
    assistant.observe(game);
    solver.requests[0]?.reply({ status: 'solved', moves: OPTIMUM, optimal: true });
    await Promise.resolve();
    const hint = assistant.hint(game);
    expect(solver.requests).toHaveLength(2);
    solver.requests[1]?.reply({ status: 'solved', moves: [9, 13, 14, 15], optimal: false });
    await expect(hint).resolves.toEqual({ tile: 9, optimal: false });
    // 9 back up is the starting board again, which lies on the optimum.
    const back = { ...game, board: move(game.board, 9) };
    await expect(assistant.hint(back)).resolves.toEqual({ tile: 13, optimal: true });
  });

  it('gives no hint for a board that is already solved', async () => {
    const solver = fakeSolver();
    const hint = createAssistant(solver).hint(createGame(createSolved(3), 'classic'));
    solver.requests[0]?.reply({ status: 'solved', moves: [], optimal: true });
    await expect(hint).resolves.toBeUndefined();
  });

  it('gives no hint when the worker cannot answer', async () => {
    const solver = fakeSolver();
    const hint = createAssistant(solver).hint(createGame(START, 'classic'));
    solver.requests[0]?.reply({ status: 'stale' });
    await expect(hint).resolves.toBeUndefined();
  });

  it('forgets an optimum that arrives after a new game started', async () => {
    const solver = fakeSolver();
    const assistant = createAssistant(solver);
    assistant.observe(played(createGame(START, 'classic'), 13));
    // The same tiles, but a new game: the optimum asked for the old one is not used.
    const fresh = played(createGame({ ...START }, 'classic'), 13);
    assistant.observe(fresh);
    solver.requests[0]?.reply({ status: 'solved', moves: OPTIMUM, optimal: true });
    await Promise.resolve();
    void assistant.hint(fresh);
    // The new game has its own request for the optimum, and the hint asks the worker.
    expect(solver.requests).toHaveLength(3);
  });

  it('gives the optimum of the starting board once it is known', async () => {
    const solver = fakeSolver();
    const assistant = createAssistant(solver);
    const game = played(createGame(START, 'classic'), 13);
    assistant.observe(game);
    const optimum = assistant.optimum(game);
    solver.requests[0]?.reply({ status: 'solved', moves: OPTIMUM, optimal: true });
    await expect(optimum).resolves.toEqual(OPTIMUM);
  });

  it('gives no optimum when the search only found a strategy solution, or for another game', async () => {
    const solver = fakeSolver();
    const assistant = createAssistant(solver);
    const game = played(createGame(START, 'classic'), 13);
    assistant.observe(game);
    solver.requests[0]?.reply({ status: 'solved', moves: [13, 14, 15], optimal: false });
    await expect(assistant.optimum(game)).resolves.toBeUndefined();
    const other = played(createGame({ ...START }, 'classic'), 13);
    await expect(assistant.optimum(other)).resolves.toBeUndefined();
  });

  it('gives the rest of a known solution from a board along it', async () => {
    const solver = fakeSolver();
    const assistant = createAssistant(solver);
    const game = played(createGame(START, 'classic'), 13);
    assistant.observe(game);
    solver.requests[0]?.reply({ status: 'solved', moves: OPTIMUM, optimal: true });
    await Promise.resolve();
    await expect(assistant.solution(game)).resolves.toEqual({ moves: [14, 15], optimal: true });
    expect(solver.requests).toHaveLength(1);
  });

  it('asks the worker for a solution off the known paths, and later hints follow it', async () => {
    const solver = fakeSolver();
    const assistant = createAssistant(solver);
    const game = played(createGame(START, 'classic'), 9);
    const solution = assistant.solution(game);
    expect(solver.requests.at(-1)).toMatchObject({ state: game.board, budgetMs: HINT_BUDGET_MS });
    solver.requests.at(-1)?.reply({ status: 'solved', moves: [9, 13, 14, 15], optimal: false });
    await expect(solution).resolves.toEqual({ moves: [9, 13, 14, 15], optimal: false });
    const asked = solver.requests.length;
    await expect(assistant.hint(game)).resolves.toEqual({ tile: 9, optimal: false });
    expect(solver.requests).toHaveLength(asked);
  });

  it('gives no solution when the worker cannot answer', async () => {
    const solver = fakeSolver();
    const solution = createAssistant(solver).solution(createGame(START, 'classic'));
    solver.requests[0]?.reply({ status: 'unavailable' });
    await expect(solution).resolves.toBeUndefined();
  });
});
