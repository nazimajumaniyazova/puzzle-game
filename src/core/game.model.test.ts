/* eslint-disable vitest/no-standalone-expect -- the commands' run() is called by fc.modelRun
   inside the test at the bottom, so its expects do run inside a test. */
import { fc, test } from '@fast-check/vitest';
import { expect } from 'vitest';

import { direction } from '../../test/arbitraries';
import type { Direction, GameAction, GameState, PuzzleState } from './index';
import {
  createGame,
  createRng,
  createShuffled,
  gameReducer,
  isSolvable,
  isSolved,
  isValid,
  move,
  slide,
} from './index';

// Model-based test: random sequences of actions run against the reducer and against a deliberately
// simple model (the list of boards seen so far and a cursor into it). After every step the two
// must agree.

interface Model {
  boards: PuzzleState[];
  cursor: number;
  moves: number;
  hints: number;
  assisted: boolean;
  status: GameState['status'];
}

interface Real {
  state: GameState;
  now: number;
}

const boardAt = (model: Model, index: number): PuzzleState => {
  const board = model.boards[index];
  if (board === undefined) throw new Error(`no board at ${String(index)}`);
  return board;
};

const current = (model: Model): PuzzleState => boardAt(model, model.cursor);

/** Undo and redo apply to a ready game (a restored one can have history) and a playing one. */
const takesMoves = (model: Model): boolean =>
  model.status === 'ready' || model.status === 'playing';

/** Tiles moved between two boards one action apart: how far the blank traveled. */
const tilesMoved = (a: PuzzleState, b: PuzzleState): number => {
  const [from, to] = [a.tiles.indexOf(0), b.tiles.indexOf(0)];
  return (
    Math.abs(Math.floor(from / a.cols) - Math.floor(to / a.cols)) +
    Math.abs((from % a.cols) - (to % a.cols))
  );
};

/** Moves the model to `index` in its history, counting the tiles that move on the way. */
const goTo = (model: Model, index: number, boards: PuzzleState[] = model.boards): void => {
  const target = boardAt({ ...model, boards }, index);
  model.moves += tilesMoved(current(model), target);
  model.boards = boards;
  model.cursor = index;
  model.status = isSolved(target) ? 'solved' : 'playing';
};

abstract class GameCommand implements fc.Command<Model, Real> {
  check(): boolean {
    return true;
  }

  run(model: Model, real: Real): void {
    real.now += 1000;
    const before = real.state;
    const wasSolved = model.status === 'solved';
    real.state = gameReducer(real.state, this.action(real.now));
    if (wasSolved && !(this instanceof NewGame)) {
      // After a win only a new game changes anything.
      expect(real.state).toBe(before);
      return;
    }
    this.update(model);
    const { state } = real;
    expect(state.board).toEqual(current(model));
    expect(state.moves).toBe(model.moves);
    expect(state.hints).toBe(model.hints);
    expect(state.assisted).toBe(model.assisted);
    expect(state.status).toBe(model.status);
    expect(isValid(state.board) && isSolvable(state.board)).toBe(true);
    expect(state.status === 'solved').toBe(isSolved(state.board));
  }

  abstract action(now: number): GameAction;
  abstract update(model: Model): void;
  abstract toString(): string;
}

abstract class BoardChange extends GameCommand {
  abstract next(board: PuzzleState): PuzzleState;

  update(model: Model): void {
    const board = current(model);
    const next = this.next(board);
    if (next === board || model.status === 'paused') return;
    goTo(model, model.cursor + 1, [...model.boards.slice(0, model.cursor + 1), next]);
  }
}

class Move extends BoardChange {
  constructor(readonly tile: number) {
    super();
  }
  next(board: PuzzleState): PuzzleState {
    return move(board, this.tile);
  }
  action(now: number): GameAction {
    return { type: 'move', tile: this.tile, now };
  }
  toString(): string {
    return `move(${String(this.tile)})`;
  }
}

class Slide extends BoardChange {
  constructor(readonly dir: Direction) {
    super();
  }
  next(board: PuzzleState): PuzzleState {
    return slide(board, this.dir);
  }
  action(now: number): GameAction {
    return { type: 'slide', direction: this.dir, now };
  }
  toString(): string {
    return `slide(${this.dir})`;
  }
}

class Undo extends GameCommand {
  update(model: Model): void {
    if (takesMoves(model) && model.cursor > 0) goTo(model, model.cursor - 1);
  }
  action(now: number): GameAction {
    return { type: 'undo', now };
  }
  toString(): string {
    return 'undo';
  }
}

class Redo extends GameCommand {
  update(model: Model): void {
    if (takesMoves(model) && model.cursor < model.boards.length - 1) {
      goTo(model, model.cursor + 1);
    }
  }
  action(now: number): GameAction {
    return { type: 'redo', now };
  }
  toString(): string {
    return 'redo';
  }
}

class Pause extends GameCommand {
  update(model: Model): void {
    if (model.status === 'playing') model.status = 'paused';
  }
  action(now: number): GameAction {
    return { type: 'pause', now };
  }
  toString(): string {
    return 'pause';
  }
}

class Resume extends GameCommand {
  update(model: Model): void {
    if (model.status === 'paused') model.status = 'playing';
  }
  action(now: number): GameAction {
    return { type: 'resume', now };
  }
  toString(): string {
    return 'resume';
  }
}

class Hint extends GameCommand {
  update(model: Model): void {
    if (model.status !== 'ready' && model.status !== 'playing') return;
    model.hints++;
    model.assisted = true;
  }
  action(): GameAction {
    return { type: 'hint' };
  }
  toString(): string {
    return 'hint';
  }
}

class Assist extends GameCommand {
  update(model: Model): void {
    if (model.status === 'ready' || model.status === 'playing') model.assisted = true;
  }
  action(): GameAction {
    return { type: 'assist' };
  }
  toString(): string {
    return 'assist';
  }
}

class NewGame extends GameCommand {
  constructor(readonly board: PuzzleState) {
    super();
  }
  update(model: Model): void {
    Object.assign(model, {
      boards: [this.board],
      cursor: 0,
      moves: 0,
      hints: 0,
      assisted: false,
      status: 'ready',
    });
  }
  action(now: number): GameAction {
    return { type: 'newGame', board: this.board, mode: 'classic', now };
  }
  toString(): string {
    return `newGame(${this.board.tiles.join(' ')})`;
  }
}

// Small boards, so random play reaches the solved state often enough to test winning.
const board = fc
  .tuple(fc.integer({ min: 2, max: 3 }), fc.integer({ min: 2, max: 3 }), fc.string())
  .map(([rows, cols, seed]) => createShuffled(rows, cols, createRng(seed)));

const commands = fc.commands(
  [
    fc.nat({ max: 9 }).map((tile) => new Move(tile)),
    direction.map((dir) => new Slide(dir)),
    fc.constant(new Undo()),
    fc.constant(new Redo()),
    fc.constant(new Pause()),
    fc.constant(new Resume()),
    fc.constant(new Hint()),
    fc.constant(new Assist()),
    board.map((start) => new NewGame(start)),
  ],
  { maxCommands: 60 },
);

const initialModel = (start: PuzzleState): Model => ({
  boards: [start],
  cursor: 0,
  moves: 0,
  hints: 0,
  assisted: false,
  status: 'ready',
});

test.prop([board, commands])('the reducer agrees with a simple model', (start, cmds) => {
  fc.modelRun(
    () => ({
      model: initialModel(start),
      real: { state: createGame(start, 'classic'), now: 0 },
    }),
    cmds,
  );
});
