# 0010. Running inside a game portal's frame

- Status: Accepted
- Date: 2026-12-21
- Issue: #157

## Context

The game is going to a game portal, CrazyGames, as well as staying on GitHub Pages. The portal
takes a zip of static files, serves them from its own file server and shows the game in a frame on
its page, which is another origin. Its basic launch needs no SDK, ads or accounts; what it does
care about here:

- **Links out.** Its rules forbid links that lead players to a playable copy of the game
  elsewhere. Share puzzle builds its link from the page's address, which inside the frame is the
  portal's file server: the link opens a bare copy of the game outside the portal. Share result
  after a daily puzzle links to the same address.
- **Caching.** The portal serves and caches the files itself. The offline worker (ADR-0009) adds
  nothing there, and a worker registered on the portal's file server outlives the upload it came
  from.
- **Paths.** The zip needs relative paths; GitHub Pages builds with `/puzzle-game/`.

Everything else (the board, saves in `localStorage`, sound, the solver) works the same in the
frame. What any option must keep: GitHub Pages does not change, and one source serves both.

## Options

### A. Detect the frame at run time

The page checks whether it is shown inside a frame (`window.self !== window.top`). If it is, it
hides Share puzzle and Share result and does not register the worker. The zip is the usual build
with relative paths, from `pnpm build:portal`.

- Pros: one build works on any portal (CrazyGames, itch.io and others) with no setting to forget.
  About ten lines and one tested function.
- Cons: anyone who frames the GitHub Pages copy also loses Share, but there the link would point at
  GitHub Pages rather than at the page that frames it, so little is lost.

### B. A separate build for portals

`pnpm build:portal` sets a build-time flag, and the portal build leaves out Share and the worker.

- Pros: the difference is fixed when building, and visible in the build command.
- Cons: two builds to keep apart, and the wrong zip uploaded by mistake is easy to miss. Each new
  portal may want its own variant.

### C. Change nothing

Upload the same build with relative paths.

- Pros: no code.
- Cons: Share leads out of the portal, against its rules, and may get the game rejected.

## Recommendation

**A.** It removes the only conflict with the portal's rules while keeping one build, and the check
is a fact of where the page runs, not a setting someone has to remember.

## Decision

A, chosen by the owner: the game detects the frame itself.

## Consequences

- Inside any frame there is no Share and no worker; on its own page the game is unchanged.
- `pnpm build:portal` builds the zip's contents into `dist/portal`; the README says how to zip it.
- If a portal ever needs its SDK (a full launch with ads or accounts), that is a new decision.
