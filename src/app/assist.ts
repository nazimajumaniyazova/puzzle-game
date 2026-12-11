import type { GameState, PuzzleState, Tile } from '../core/index';
import { move } from '../core/index';
import type { SolverClient } from './solver';

/**
 * The optimal search for the starting board runs in the background, so it may take long; while
 * it runs, the worker answers nothing else, so it must still end well within a minute.
 */
export const OPTIMUM_BUDGET_MS = 10_000;
/** A player waits for a hint, so its search gets a second, then the constructive solver answers. */
export const HINT_BUDGET_MS = 1000;
/** The optimal search is tried up to 4×4 (ADR-0004); larger boards have no known optimum. */
const MAX_OPTIMAL_CELLS = 16;

/** The next tile to move, and whether it lies on a shortest solution. */
interface Hint {
  readonly tile: Tile;
  readonly optimal: boolean;
}

interface Assistant {
  /** Called with every new game state. */
  observe(game: GameState): void;
  /**
   * The next move from the game's board, or undefined when the worker cannot answer. The board
   * may have changed by the time it resolves; the caller checks.
   */
  hint(game: GameState): Promise<Hint | undefined>;
  /** The shortest solution from the game's starting board, once the background search ends. */
  optimum(game: GameState): Promise<readonly Tile[] | undefined>;
}

/** A solution from a board, which also answers every board met along it. */
interface Path {
  readonly from: PuzzleState;
  readonly moves: readonly Tile[];
  readonly optimal: boolean;
}

const sameBoard = (a: PuzzleState, b: PuzzleState): boolean =>
  a.tiles.every((tile, cell) => tile === b.tiles[cell]);

/** The move `path` makes from `board`, if the path passes through it. */
function nextOnPath(path: Path | undefined, board: PuzzleState): Hint | undefined {
  if (path === undefined) return undefined;
  let current = path.from;
  for (const tile of path.moves) {
    if (sameBoard(current, board)) return { tile, optimal: path.optimal };
    current = move(current, tile);
  }
  return undefined;
}

/**
 * Hints and the optimum for the game on screen. Once a game is played, the optimum for its
 * starting board is searched in the background; a hint on a board along a known solution (that
 * optimum or the last hint's solution) is answered at once, and any other board is sent to the
 * worker. A subpath of a shortest solution is itself shortest, so "optimal" carries over.
 */
export function createAssistant(solver: Pick<SolverClient, 'solve'>): Assistant {
  let optimumFor: PuzzleState | undefined;
  let optimum: Path | undefined;
  let optimumSearch: Promise<Path | undefined> = Promise.resolve(undefined);
  let last: Path | undefined;

  return {
    observe(game) {
      if (game.status === 'ready' || game.start === optimumFor) return;
      const start = game.start;
      optimumFor = start;
      optimum = undefined;
      last = undefined;
      if (start.rows * start.cols > MAX_OPTIMAL_CELLS) return;
      optimumSearch = solver
        .solve(start, { budgetMs: OPTIMUM_BUDGET_MS, waitForTables: true })
        .then((answer) => {
          if (answer.status !== 'solved' || !answer.optimal) return undefined;
          const found = { from: start, moves: answer.moves, optimal: true };
          if (optimumFor === start) optimum = found;
          return found;
        });
    },

    async hint(game) {
      const known = nextOnPath(optimum, game.board) ?? nextOnPath(last, game.board);
      if (known !== undefined) return known;
      const answer = await solver.solve(game.board, {
        budgetMs: HINT_BUDGET_MS,
        waitForTables: false,
      });
      if (answer.status !== 'solved') return undefined;
      const [tile] = answer.moves;
      if (tile === undefined) return undefined;
      last = { from: game.board, moves: answer.moves, optimal: answer.optimal };
      return { tile, optimal: answer.optimal };
    },

    async optimum(game) {
      const found = await optimumSearch;
      return found?.from === game.start ? found.moves : undefined;
    },
  };
}
