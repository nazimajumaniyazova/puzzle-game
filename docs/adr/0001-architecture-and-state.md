# 0001. Architecture and state management

- Status: Accepted
- Date: 2026-12-01
- Issue: #10

## Context

The new game is one screen: a board, a header (time, moves, size, new game, undo/redo, sound,
theme) and a win dialog. All game rules live in a pure core (`src/core`) with a reducer
`gameReducer(state, action)`, where time arrives in actions. The UI only has to turn a
`GameState` into DOM and turn input into actions.

The hardest UI requirement comes in stage 3 (ADR-0003). Tiles must stay in DOM order that
matches their visual order, and they must animate with FLIP. That means reading layout before a
change and animating after it, keeping focus on the moved tile, and stopping animations cleanly
when moves come fast. Whatever we pick must not get in the way of that.

`CLAUDE.md` lists React and Preact under "Deliberately not doing", pending this ADR.

## Options

### A. Vanilla TypeScript, a small store and a render function

A ~40-line store (`getState`, `dispatch`, `subscribe((next, prev, action) => …)`) and
`render(prev, next)`, which updates only what changed with `createElement` and `textContent`.

- Pros: no runtime dependency, smallest bundle. Full control over DOM order, layout reads and
  writes, focus and the Web Animations API, which is exactly what FLIP needs. With `prev` and
  `next` the render function knows which tiles moved, so no diffing library is needed. Shows
  DOM knowledge, which React does not.
- Cons: we write by hand what a framework gives for free: updating only the changed nodes and
  cleaning up event listeners. A second screen or many components would make it grow. Fewer
  conventions, so code review must keep `ui` tidy.

### B. Preact (with Signals or `useReducer`)

- Pros: a component model and JSX for about 4 KB. Familiar to anyone who knows React. The
  reducer from the core plugs straight into `useReducer`.
- Cons: a dependency and a JSX build setup for one screen. FLIP and focus handling still need
  refs and layout effects, so the hardest part is manual anyway. Changes the "Deliberately not
  doing" list.

### C. React

- Pros: the industry standard, with the largest ecosystem and tooling.
- Cons: tens of KB for one screen. The same refs and layout-effect work for FLIP as in B.
  React is already demonstrated in Buzzkill, so here it adds nothing new to the portfolio.

## Recommendation

**A.** The screen is small, the logic is already in a pure reducer, and the one hard UI problem
(DOM order, FLIP, focus) is solved by direct DOM work in any of the options. A framework would
add a dependency without removing that work. If the UI ever grows past one screen, a new ADR can
supersede this one; the core and the store do not change in that case.

## Decision

Option A, chosen by the owner on 2026-12-01, following the recommendation.

## Consequences

- Easier: no runtime dependency; the UI gets full control over DOM order, layout reads and
  writes, focus and animations, which ADR-0003 relies on. The store and `render` are plain
  functions and are tested directly.
- Harder: updating only the changed nodes and cleaning up listeners is our own code. Review has
  to keep `src/ui` small and consistent.
- `src/app/store.ts` (`getState`, `dispatch`, `subscribe`) and `src/ui/render.ts`
  (`render(prev, next)`) are built in stage 3. The test environment for `render` is chosen
  there too.
- React, Vue and Preact stay in "Deliberately not doing".
- Revisit if the game grows past one screen; a new ADR would supersede this one, and the core and
  the store would not change.
