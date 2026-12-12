# 0008. Keeping the player's picture

- Status: Accepted
- Date: 2026-12-12
- Issue: #108

## Context

Picture mode (#109) cuts an image into tiles. The player picks one of a few built-in CC0 pictures
or a photo of their own. The photo is cropped to a square with `createImageBitmap` and never
leaves the device, and the UI says so.

The question is what happens to the player's own photo after a reload. The game already survives
a reload: autosave keeps the board, the moves and the clock in `localStorage` (about 1 KB). A
built-in picture can be kept the same way, as its name in the save. A photo cannot: only the
player's file holds it, and a page cannot reopen a file by itself.

What any option must keep:

- **Privacy.** The photo is never uploaded. Anything kept stays in this browser, and the player
  can remove it.
- **Failures are expected, not errors.** Storage can be blocked, full or cleared by the browser.
  Then the game goes on with numbers or a built-in picture and says why; it does not throw.
- **No new dependency.** A library for browser storage would solve no problem that this one
  picture has.

## Options

### A. Do not keep the photo

The photo lives in memory only. After a reload, the saved game continues with numbered tiles,
and a short notice says the photo has to be chosen again.

- Pros: nothing to write. Nothing of the photo is stored anywhere, which is the simplest thing
  to explain in the UI.
- Cons: a reload, a closed tab or a phone that unloads the page in the background turns the
  picture game into a numbers game. On a phone, choosing the photo again means opening the gallery
  each time.

### B. Keep the last photo in IndexedDB

After cropping, the photo is scaled down to at most 1024 × 1024 and stored as one `Blob`
(typically 100–300 KB) under a fixed key, replacing the previous one. The save notes that the
game uses the player's photo. On start, the app reads the `Blob` back. A "Forget my photo" button
deletes it.

- Pros: a reload continues the same picture game. IndexedDB stores binary data as it is, and its
  quota is far larger than one photo. The calls the app needs (open, get, put, delete) fit in about
  50 lines of `src/app`. Unit tests use a small fake of those calls, as the storage tests already
  do for `localStorage`, and the e2e tests run against the real IndexedDB in three browsers.
- Cons: a second storage API, and an asynchronous one. Every call needs an error path, and the
  first picture may appear a moment after the board. The photo stays in the browser until the
  player removes it or the browser clears site data, so the UI has to say that, not only "never
  leaves the device".

### C. Keep the last photo in `localStorage` as a data URL

The same downscaled photo, encoded as a JPEG data URL in `localStorage`, next to the save.

- Pros: one storage API for everything, synchronous, with the read and write helpers the app
  already has.
- Cons: base64 makes the photo a third larger, and all of it is encoded and written on the main
  thread. `localStorage` holds about 5 MB per site, shared with the save and the records. A photo
  that fills it would make the save fail, and with it the progress the player cares about more.

## Recommendation

**B.** The problem it solves is concrete: picture games are the ones most likely to be played on a
phone, and phones unload pages in the background. A adds friction exactly there. C puts the save,
which the player cares about more, at risk to keep a picture. B costs about 50 lines and an async
error path. The privacy text becomes "stays on this device", with a button to forget the photo.

## Decision

Option B, keep the last photo in IndexedDB, chosen by the owner on 2026-12-12, following the
recommendation.

## Consequences

- One small module in `src/app` wraps the IndexedDB calls (open, get, put, delete) and returns a
  typed result; it never throws. Its unit tests use a fake of those calls.
- Only the last photo is kept, scaled down to at most 1024 × 1024, under one fixed key. A new
  photo replaces it.
- The photo is stored as its bytes and type, not as a `Blob`: WebKit refuses Blobs in IndexedDB
  when it keeps no data on disk, as in Safari's private windows. The app turns the bytes back into
  a `Blob` when it reads them.
- The save records only that the game uses the player's photo, never the image itself.
- If the photo cannot be read back, the saved game goes on with numbered tiles and a notice says
  why.
- The UI says the photo stays on this device and is never uploaded, and offers a "Forget my
  photo" button that deletes it.
- The e2e test of picture mode loads a test image, reloads the page and checks that the picture is
  still there, then forgets it.
