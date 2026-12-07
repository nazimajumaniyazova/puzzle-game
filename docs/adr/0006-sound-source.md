# 0006. Where the move sound comes from

- Status: Accepted
- Date: 2026-12-07
- Issue: #23

## Context

The 2022 game plays a click on every move from `public/sounds/sound-two.mp3`. Nobody recorded
where the three sound files came from (known problem 12), so `ASSETS.md` lists them as unknown.
The file that is used carries an ID3 tag "Copyright Alan McKinney". The tag names an author but not
a license, and the license decides whether the file may be shipped in a public repository and on
GitHub Pages. The other two files (`sound.mp3`, `sound.wav`) are not used by any code.

What the new sound needs, whatever its source:

- It plays only on a move that happens, never on a click that changes nothing (known problem 9).
- A toggle turns it off, and the choice is kept across visits.
- It plays at once on fast moves: Web Audio, not an `<audio>` element that has to rewind.
- Browsers allow audio only after a user gesture, so the audio context starts on the first move.
- If audio is not available, the game says so once and goes on without sound.

## Options

### A. Keep the 2022 sound after finding its license

The owner finds where `sound-two.mp3` was downloaded in 2022 and what its license says.

- Pros: the game sounds as it always did. No new file.
- Cons: depends on finding a source from 2022. If the license needs attribution, the
  page must show it; if it is "personal use only", the file cannot be shipped at all and we are
  back to B or C. The file has to be fetched and decoded, which can fail.

### B. Replace it with a CC0 sound

Take one short click from a CC0 pack, for example Kenney "Interface Sounds", and record the source
and license in `ASSETS.md`. The app fetches it once and decodes it into a buffer.

- Pros: a designed sound, chosen by ear. CC0 needs no attribution and leaves no doubt.
- Cons: a new binary file in the repository and one more request. Fetching and decoding can fail,
  so the app needs that error path and a test for it.

### C. Make the click in code with Web Audio

A short tone from an `OscillatorNode` with a fast volume envelope from a `GainNode`: about 20 lines
in `src/ui`. No file at all.

- Pros: nothing to license and nothing to download, so no fetch or decode failure; the only error
  is "no Web Audio", which is easy to test. The pitch and length are parameters, so a win chime
  costs a few more lines.
- Cons: a simple synthetic tone, not a recorded sound. Tuning it to sound pleasant takes trial by
  ear on real speakers.

## Recommendation

**C.** It removes the licensing question instead of answering it, and it has the fewest failure
paths: no file, no request, no decoding. If the tone does not sound good on a real phone, B is the
fallback through a new ADR. In every option the three 2022 files leave the repository with
`public/legacy/` in #27.

## Decision

Option C, chosen by the owner on 2026-12-07, following the recommendation.

## Consequences

- `src/ui` makes the click with an `OscillatorNode` and a `GainNode` envelope. The game ships
  no sound file, and `ASSETS.md` has nothing to list for sound.
- The `AudioContext` is created or resumed on the first move, which is a user gesture. Without
  Web Audio the toggle reports that sound is unavailable and the game goes on silently.
- The click plays only when the board changed, so a click on a tile that cannot move is silent
  (regression test for known problem 9). The toggle's state is kept in `localStorage`.
- The three 2022 files stay until #27 removes `public/legacy/`, which still uses them; then
  `ASSETS.md` drops their row (known problem 12).
- If the tone sounds poor on real devices, a new ADR can switch to a CC0 file (option B).
