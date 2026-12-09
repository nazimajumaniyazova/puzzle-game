# 0007. The game's name

- Status: Accepted
- Date: 2026-12-09
- Issue: #26

## Context

The 2022 page is titled "Gem Puzzle by NJ": "Gem Puzzle" was the name of the RS School task, and
"NJ" is the author's initials. The README calls it "15 Puzzle". The rewrite has no visible title
at all yet. #26 gives the page its metadata, so the name has to be settled now.

The name appears in:

- the `<title>` (browser tabs, bookmarks and search results);
- a visible `<h1>` above the board, which the page does not have yet;
- the meta description and the README heading.

The repository name `puzzle-game` stays in every option, because it is part of the GitHub Pages
address. The author's name moves to `<meta name="author">` and the README, so the title does not
need initials.

What the name should do:

- Say what the game is to someone who finds it in a tab or a search result.
- Fit every board size: the game offers 3×3 to 8×8, not only the 4×4 "fifteen".
- Avoid clashing with the name of an existing app or trademark.

## Options

### A. "Gem Puzzle"

Keep the 2022 name and drop "by NJ".

- Pros: continuity with the 2022 version, the `v1.0.0` tag and its release notes. "Gem puzzle" is
  one of the established names for the fifteen puzzle, so it is not made up.
- Cons: few players know the name, and it suggests a match-three game with gems. It also reads as
  the name of a course assignment rather than a game.

### B. "Sliding Puzzle"

The plain name of the genre.

- Pros: says exactly what it is and fits every size. It matches the repository name and how people
  search for this kind of game. The rewrite already uses it in `next.html`.
- Cons: generic, so it is not memorable and does not stand out among many games of the same
  name. That matters little for a portfolio project with no store listing.

### C. An original name, chosen by the owner

For example "Slide", "Shift" or "Tile Run"; the owner picks or invents one.

- Pros: memorable and personal, and makes the project feel like a product.
- Cons: one more thing to choose and defend. Short words are usually already the names of apps, so
  the name needs a search for clashes first. A name alone does not say what the game is, so the
  title would need a subtitle, for example "Shift: a sliding puzzle".

## Recommendation

**B, "Sliding Puzzle".** It tells a stranger in one look what the page is, covers every board size
and needs no clash search. The history from "Gem Puzzle" stays visible in the README, the `v1.0.0`
release and the git log. If the owner wants a name of her own, C with the subtitle keeps that
clarity.

## Decision

Option B, "Sliding Puzzle", chosen by the owner on 2026-12-09, following the recommendation.

## Consequences

- `<title>`, the visible `<h1>`, the meta description and the README heading say "Sliding
  Puzzle".
- `<meta name="author">` names the author, so the title carries no initials.
- The repository name and the Pages address do not change.
