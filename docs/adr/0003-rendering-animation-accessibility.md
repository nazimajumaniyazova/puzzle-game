# 0003. Rendering, animation and accessibility

- Status: Accepted
- Date: 2026-12-03
- Issue: #19

## Context

Stage 3 replaces the 2022 screen. The board must look and move well, but the hard requirement is
access: **the order of the tiles in the DOM must match the order on screen.** Tab moves focus in
DOM order, and a screen reader reads in DOM order. If they follow tile numbers instead of
positions, the page fails WCAG 1.3.2 (Meaningful Sequence) and 2.4.3 (Focus Order). The 2022 game
avoided the question by using `span` elements: no keyboard, no focus, no roles (known problem 7).

Other constraints:

- **Fast input.** Holding an arrow key or swiping quickly sends moves faster than an animation
  lasts. A new move must not make a tile jump or end up in the wrong place.
- **Focus stays.** After Enter on a focused tile, focus stays on that tile in its new cell.
- **A row shift.** A click can move up to 7 tiles at once (a whole row on 8×8).
- **Win after the animation.** The win dialog opens when the last tile lands, not seconds later
  (known problem 4).
- **Reduced motion.** With `prefers-reduced-motion: reduce` there is no animation.
- **Sizes 2×2 to 8×8,** down to a 320 px wide screen.

Whatever the option, these parts are the same: every tile is a `<button>` named by its number and
place ("5, row 2, column 3"); tiles that cannot move are marked with `aria-disabled` but stay
focusable, so Tab reaches every tile; a polite live region announces moves and the win; sizes and
colors come from tokens. Logic worth testing (FLIP offsets, which DOM nodes to move, tile labels)
lives in pure functions with unit tests.

## Options

### A. CSS Grid, reorder the DOM, animate with FLIP

The board is a CSS Grid; the browser places each tile by its order in the DOM. After a move the
render function moves only the tiles that changed cells, then animates them with the FLIP
technique through the Web Animations API:

1. **First:** read where the moving tiles are on screen (`getBoundingClientRect`, which includes a
   running animation, so an interrupted tile starts from where it really is).
2. **Last:** move the DOM nodes; read the new positions.
3. **Invert and play:** start each tile at the old position with `transform` and animate it to
   none. A new move cancels the tile's running animation first.

All reads happen before all writes, so the browser lays out once per move. Moving a focused node
loses focus in most browsers; `moveBefore()` keeps it where supported, and elsewhere the render
function focuses the tile again. `animation.finished` tells when to open the win dialog.

- Pros: DOM order equals visual order by construction, so Tab and screen readers are right with no
  extra work. CSS Grid does the layout for every size and screen width, with no position math in
  JavaScript. Animations are cancelable and only use `transform`, which the compositor handles.
  Each tile animates on its own, so fast moves stay smooth.
- Cons: the most code of the three, perhaps 100 lines for rendering and FLIP. Focus needs care when
  a node moves. Each move reads layout, which is cheap for at most 7 tiles.

### B. Fixed DOM order, tiles placed with `transform`

Tiles stay in the DOM in number order and are placed absolutely with
`transform: translate(…)`. A CSS transition animates every change.

- Pros: the simplest animation: change a custom property and the transition runs. A transition starts from the current value when interrupted, so fast moves are smooth. Nodes never move, so focus is never
  lost.
- Cons: **fails the main requirement.** Tab and the screen reader go 1, 2, 3… wherever the tiles
  are. Fixing that means managing `tabindex` by hand and still leaves the reading order wrong, or
  reordering the DOM anyway, which is option A with harder layout. Positions and sizes must be
  computed for every board size and screen width.

### C. Reorder the DOM, animate with View Transitions

The same DOM reordering as A, wrapped in `document.startViewTransition()`. Each tile gets a
`view-transition-name`, and the browser animates snapshots from old to new positions.

- Pros: DOM order is right, as in A. The least animation code: no measuring, no FLIP math.
- Cons: one view transition runs at a time per document. A new move skips the running transition
  to its end, so fast key presses make tiles jump instead of glide. During the transition the user
  sees snapshots, not the live buttons. Every tile needs a unique name (64 on 8×8). Focus is lost
  on a node move just as in A. Support is newer than the Web Animations API and still differs
  between browsers in details.

## Recommendation

**A.** It is the only option that meets the accessibility requirement by construction and stays
smooth under fast input. The extra code is small and testable: FLIP offsets and the list of DOM
moves are pure functions, and e2e tests check focus, Tab order and the timing of the win dialog.

## Decision

Option A, chosen by the owner on 2026-12-03, following the recommendation.

## Consequences

- `src/ui` renders the board as a CSS Grid of `<button>` tiles in board order. After a move it
  moves only the DOM nodes whose cells changed and animates them with FLIP through the Web
  Animations API.
- FLIP offsets and the list of DOM moves are pure functions with unit tests; the DOM code that
  uses them stays thin.
- Focus is kept with `moveBefore()` where the browser supports it and restored by hand
  elsewhere. E2E tests check that focus stays on the moved tile and that Tab follows the visual
  order.
- The win dialog waits for `animation.finished`; with reduced motion there is no animation and
  it opens at once.
- If fast input still looks wrong on a real device, a new ADR can revisit this; View Transitions
  (option C) is the alternative to try.
