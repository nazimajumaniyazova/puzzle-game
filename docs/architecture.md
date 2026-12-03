# Architecture

A one-screen game with all of its rules in a pure core. This page shows how the parts fit
together. The reasons behind each choice are in the [ADRs](adr/README.md).

## Layers

```mermaid
flowchart TD
  app["app<br/>store, effects, bootstrap"]
  ui["ui<br/>render, animation, input, dialogs, sound"]
  solver["solver<br/>search algorithms (stage 4)"]
  worker["solver/worker.ts<br/>Web Worker wrapper"]
  core["core<br/>pure game logic"]

  app --> ui
  app --> core
  app -. "messages" .-> worker
  worker --> solver
  ui --> core
  solver --> core
```

| Layer        | Contents                                               | May use                  |
| ------------ | ------------------------------------------------------ | ------------------------ |
| `src/core`   | Board model, solvability, shuffle, reducer, codec      | nothing                  |
| `src/solver` | Optimal and fallback solvers (stage 4)                 | `core`                   |
| `src/ui`     | DOM rendering, animation, input, dialogs, sound        | `core`                   |
| `src/app`    | Store, effects (timer, storage, URL, worker), start-up | `core`, `ui`, the worker |

`src/core` and `src/solver` are pure: no DOM, no timers, no `Math.random`, no `Date`. Two tools
enforce the arrows, so a violation fails the build rather than waiting for a review:

- **The compiler.** `tsconfig.core.json` has no DOM and no Node types, so `document`, `window` or
  `setTimeout` in the core is a type error.
- **ESLint.** `import-x/no-restricted-paths` rejects imports against the arrows, and the pure
  layers may not call `Math.random`, `Date.now` or `new Date()`.

## The core

```mermaid
flowchart LR
  types["types.ts<br/>PuzzleState, Tile, Direction"]
  puzzle["puzzle.ts<br/>createSolved, move, slide,<br/>movableTiles, isSolved, isValid,<br/>manhattanDistance"]
  solvability["solvability.ts<br/>countInversions, isSolvable,<br/>explainSolvability"]
  rng["rng.ts<br/>createRng"]
  shuffle["shuffle.ts<br/>createShuffled"]
  game["game.ts<br/>gameReducer, elapsedMs"]
  codec["codec.ts<br/>encodePuzzle, decodePuzzle"]
  save["save.ts<br/>toSave, fromSave"]

  puzzle --> types
  solvability --> types
  shuffle --> puzzle
  shuffle --> solvability
  shuffle --> rng
  game --> puzzle
  game --> solvability
  codec --> puzzle
  codec --> solvability
  save --> codec
  save --> game
```

Everything public is exported from `src/core/index.ts`. Expected failures, such as a broken
link or a corrupted save, come back as typed results (`{ ok: false, error }`) and never throw.

## Data flow

```mermaid
flowchart LR
  input["input<br/>click, key, swipe"] -->|"action + now"| store
  store -->|"state, action"| reducer["gameReducer<br/>(core)"]
  reducer -->|"next state"| store
  store -->|"prev, next"| render["render<br/>(ui)"]
  store -->|"prev, next, action"| effects["effects<br/>(app)"]
  effects -->|"timer tick, saved game,<br/>link, solver result"| store
```

- **One place for change.** Every change to a game goes through `gameReducer`. An action that
  cannot apply returns the same object, so the store skips rendering and saving.
- **Time arrives in actions.** Each action carries `now`; the reducer never reads the clock.
  `elapsedMs(state, now)` is a pure function, and the on-screen timer is an effect.
- **Effects live at the edge.** The store (about 40 lines: `getState`, `dispatch`,
  `subscribe`) calls subscribers with `(next, prev, action)`. Rendering, the timer, autosave, sound
  and the solver worker are subscribers in `app` and `ui` (stage 3 and 4).
- **Boards from outside are checked.** Links and saves pass through `decodePuzzle` and `fromSave`;
  the reducer also ignores a `newGame` with a board that is malformed, unsolvable or solved.

## Game status

```mermaid
stateDiagram-v2
  [*] --> ready: newGame
  ready --> playing: first move
  playing --> paused: pause
  paused --> playing: resume
  playing --> solved: move that solves
  ready --> solved: first move solves
  solved --> ready: newGame
```

A `newGame` is accepted from every status. Only `playing` has a running clock. After a win every
action except `newGame` is ignored.

## How the core is tested

| Method                      | Where                  | What it shows                                                         |
| --------------------------- | ---------------------- | --------------------------------------------------------------------- |
| Exhaustive search           | `*.exhaustive.test.ts` | `isSolvable` equals reachability on every board up to 9 cells (proof) |
| Property-based (fast-check) | `*.test.ts`            | Rules on thousands of random boards from 2×2 to 8×8                   |
| Model-based (`fc.commands`) | `game.model.test.ts`   | The reducer agrees with a simple model over random action sequences   |
| Examples and 2022 fixtures  | `*.test.ts`            | Contracts and regressions for the old game's known problems           |

Pull requests run 200 cases per property; the nightly workflow runs 10 000.
