# Architecture Decision Records

Short records of decisions that are expensive to reverse or that the owner chose between options.

## How to write one

1. Copy `0000-template.md` to `NNNN-kebab-title.md` with the next free number.
2. Fill in context, 2–3 options with pros and cons, and a recommendation. Status: `Proposed`.
3. Open a PR labeled `needs decision`. The owner picks an option in the review.
4. Record the choice and its reason, set status to `Accepted`, merge.

A decision that later changes gets a new ADR that supersedes the old one; the old one is not
rewritten.

## Index

| ADR                                               | Title                                   | Status   |
| ------------------------------------------------- | --------------------------------------- | -------- |
| [0001](0001-architecture-and-state.md)            | Architecture and state management       | Accepted |
| [0002](0002-board-generation.md)                  | Board generation                        | Accepted |
| [0003](0003-rendering-animation-accessibility.md) | Rendering, animation and accessibility  | Accepted |
| [0004](0004-solver-strategy.md)                   | Solver strategy                         | Accepted |
| [0005](0005-mutation-testing.md)                  | Mutation testing                        | Accepted |
| [0006](0006-sound-source.md)                      | Where the move sound comes from         | Accepted |
| [0007](0007-game-name.md)                         | The game's name                         | Accepted |
| [0008](0008-picture-storage.md)                   | Keeping the player's picture            | Accepted |
| [0009](0009-offline-and-install.md)               | Playing offline and installing the game | Accepted |
| [0010](0010-game-portal-frame.md)                 | Running inside a game portal's frame    | Accepted |
