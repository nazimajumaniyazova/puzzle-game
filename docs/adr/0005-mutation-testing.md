# 0005. Mutation testing

- Status: Accepted
- Date: 2026-12-03
- Issue: #17

Numbered 0005 because the plan and the issues already use 0003 for rendering (#19) and 0004 for
the solver.

## Context

The core has 100% line and branch coverage. Coverage only says that every line _ran_ during the
tests, not that a test would _fail_ if the line were wrong. Mutation testing measures that: it
makes small changes to the code (flips `<` to `<=`, removes a condition, swaps `rows` and `cols`,
returns early) and counts how many of these "mutants" make at least one test fail. The share of
killed mutants is the mutation score.

The proof of solvability is the main claim of this project, so the strength of its tests matters
more than in a usual app. So far I checked it by hand, twice, and both times the tests caught the
bug:

- swapping `rows` and `cols` in the solvability rule broke 6 tests (#53);
- allowing moves during a pause broke the model-based test, which shrank it to three actions (#59).

These were two hand-picked mutants. A tool tries hundreds.

The plan proposes Stryker for `src/core` and, from stage 4, `src/solver`, run by hand or nightly,
with a mutation score of at least 90%.

## Options

### A. Stryker in the nightly workflow, also runnable by hand

`@stryker-mutator/core` and `@stryker-mutator/vitest-runner` as dev dependencies, a
`pnpm mutate` script, a nightly job (and manual dispatch) that fails below 90% and uploads the HTML
report.

- Pros: an objective, repeatable number that is checked every night; the report shows exactly
  which mutant survived and where, so a weak test is easy to find. A failing night shows the
  problem a day after it appears, not before a release.
- Cons: two dev dependencies with their transitive packages. A run takes minutes, not seconds:
  every mutant reruns the tests that cover it, and the exhaustive tests take about 2 s. Some mutants
  are equivalent (they change nothing observable) and need a `// Stryker disable` comment with a
  reason. Vitest 5 support has to be checked at setup; the runner declares `vitest >= 2`.

### B. Stryker by hand only

The same tools and `pnpm mutate`, but no CI job. Run before each release.

- Pros: no CI minutes; the number is there when needed.
- Cons: easy to forget; the score can drop without anyone noticing until the next manual run.

### C. No tool: targeted manual mutations in PRs

Keep doing what #53 and #59 did: in a PR that changes the core, break the code on purpose in
one or two likely places and show that the tests fail.

- Pros: no dependency; each check targets a real risk of that change.
- Cons: subjective and not repeatable; it only tries the mutants someone thinks of, which are
  rarely the ones that survive.

## Recommendation

**A.** The project's claim is that its tests prove something, and a mutation score is the
evidence for that claim. The cost is a nightly job and two dev dependencies. Start with
`src/core` and a threshold of 90%; add `src/solver` in stage 4. If the first run is much slower
than expected, the exhaustive tests can be left out of the mutation run, which this ADR would then
record.

## Decision

None of the options with mutation testing. The owner decided on 2026-12-03 not to add mutation
testing to the project, against the recommendation.

## Consequences

- No Stryker dependencies, no `pnpm mutate` script and no mutation job in the nightly workflow.
- The strength of the core tests rests on what is already there: the exhaustive proofs, the
  property-based and model-based tests, and 100% line and branch coverage of `src/core`.
- `CLAUDE.md` lists mutation testing under "Deliberately not doing"; bringing it back takes a new
  ADR that supersedes this one.
