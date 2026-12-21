import { createAssistant, OPTIMUM_BUDGET_MS } from './app/assist';
import { restoreGame, startAutosave } from './app/autosave';
import { startClock } from './app/clock';
import { isEmbedded } from './app/embed';
import { keepOffline } from './app/offline';
import { browserPhotoStore, deletePhoto, loadPhoto, savePhoto } from './app/photo';
import { loadRecords, saveRecords } from './app/records';
import { playMoves, replay } from './app/replay';
import { loadSettings, saveSettings } from './app/settings';
import { browserShareEnv, puzzleLink, share } from './app/share';
import { createSolverClient } from './app/solver';
import { createStore } from './app/store';
import { loadStreak, saveStreak } from './app/streak';
import type { GameState, Records } from './core/index';
import {
  bestMoves,
  createGame,
  createRng,
  createShuffled,
  currentStreak,
  dailyPuzzle,
  decodePuzzle,
  extendStreak,
  gameReducer,
  msUntilNextDay,
  recordWin,
  solvedCount,
  utcDay,
} from './core/index';
import type { PictureChoice, SoundState } from './ui/index';
import {
  announce,
  applyTheme,
  applyTileColor,
  bindInput,
  createBoardView,
  createHeader,
  createLabDialog,
  createLiveRegion,
  createPictureDialog,
  createRecordsDialog,
  createSettingsDialog,
  createSound,
  createWinDialog,
  dailyResult,
  dailyStatus,
  describeHint,
  isMove,
  linkErrorNotice,
  pictureUrl,
  squarePhoto,
} from './ui/index';

// One clock for actions, the on-screen timer and autosave: performance.now() is monotonic.
const now = (): number => performance.now();
// The core takes randomness only through a seed; the page picks a fresh one for each game.
const randomSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
const shuffled = (size: number) => createShuffled(size, size, createRng(randomSeed()));

const app = document.querySelector('#app');
if (app === null) throw new Error('index.html has no #app element');

// A puzzle link (?p=4x4.…) wins over the saved game. The parameter is removed at once, so a
// reload continues the saved game instead of starting the link again.
const link = new URLSearchParams(location.search).get('p');
if (link !== null) history.replaceState(null, '', location.pathname);
const linked = link === null ? undefined : decodePuzzle(link);
const restored = restoreGame();
// Inside a game portal's frame, sharing and the offline worker are left out (ADR-0010).
const embedded = isEmbedded();

const initialGame = (): GameState => {
  if (linked?.ok) return createGame(linked.state, 'shared');
  return restored.ok ? restored.state : createGame(shuffled(4), 'classic');
};
const store = createStore(gameReducer, initialGame());

let settings = loadSettings();
// Before anything is drawn, so the page does not flash in the other theme or tile color.
applyTheme(settings.theme);
applyTileColor(settings.tileColor);
const sound = createSound();
const playClick = (): boolean => sound?.click(settings.moveSound) ?? false;
// Set when the browser refuses to play, so the toggle stops offering sound.
let soundFailed = false;
const soundState = (): SoundState => {
  if (sound === undefined || soundFailed) return 'unavailable';
  return settings.sound ? 'on' : 'off';
};

const settingsDialog = createSettingsDialog({
  setTheme(theme) {
    settings = { ...settings, theme };
    saveSettings(settings);
    applyTheme(theme);
  },
  setTileColor(tileColor) {
    settings = { ...settings, tileColor };
    saveSettings(settings);
    applyTileColor(tileColor);
  },
  setMoveSound(moveSound) {
    settings = { ...settings, moveSound };
    saveSettings(settings);
  },
  previewSound: playClick,
});
settingsDialog.showChoices(settings);

/** The sound toggle and the sound settings follow whether sound is on, off or impossible. */
const showSound = (): void => {
  header.showSound(soundState());
  settingsDialog.showSound(soundState());
};

const header = createHeader({
  newGame(size) {
    store.dispatch({ type: 'newGame', board: shuffled(size), mode: 'classic', now: now() });
  },
  daily() {
    // The calendar date, unlike performance.now(), which only measures time within this page.
    const day = utcDay(Date.now());
    store.dispatch({ type: 'newGame', board: dailyPuzzle(day), mode: 'daily', day, now: now() });
  },
  share() {
    shareGame();
  },
  undo() {
    store.dispatch({ type: 'undo', now: now() });
  },
  redo() {
    store.dispatch({ type: 'redo', now: now() });
  },
  hint() {
    askHint();
  },
  solve() {
    solveForMe();
  },
  togglePause() {
    const type = store.getState().status === 'paused' ? 'resume' : 'pause';
    store.dispatch({ type, now: now() });
  },
  showRecords() {
    // The calendar date, like the daily puzzle: a streak ends when a whole day passes without one.
    const streakDays = currentStreak(streak, Date.now());
    recordsDialog.show(records, { solved: solvedCount(records), streakDays });
  },
  showLab() {
    // Time in the Lab is not play time.
    if (store.getState().status === 'playing') store.dispatch({ type: 'pause', now: now() });
    labDialog.show(store.getState().board);
  },
  showPictures() {
    pictureDialog.show(pictureState());
    // The kept photo is read on first need, so a player who never picks one never opens IndexedDB.
    void readPhoto().then(() => {
      pictureDialog.update(pictureState());
    });
  },
  togglePeek() {
    setPeek(!peeking);
  },
  toggleSound() {
    if (soundState() === 'unavailable') return;
    settings = { ...settings, sound: !settings.sound };
    // A failed save needs no notice of its own: autosave already says storage does not work.
    saveSettings(settings);
    showSound();
  },
  showSettings() {
    settingsDialog.show();
  },
});
showSound();
const board = createBoardView();
const winDialog = createWinDialog({
  playAgain() {
    const size = store.getState().board.rows;
    store.dispatch({ type: 'newGame', board: shuffled(size), mode: 'classic', now: now() });
  },
  showSolution() {
    playOptimum();
  },
  shareResult,
  closed() {
    // The browser returns focus to where it was before the dialog, which is nowhere after a click
    // in some browsers; the board is where the player goes on.
    if (!board.element.contains(document.activeElement)) board.focus();
  },
});
// Opened from its button, so the browser returns focus there when it closes.
const recordsDialog = createRecordsDialog();
const solver = createSolverClient();
const labDialog = createLabDialog({
  play(next) {
    // Like a shared link: a board the player arranged does not set records.
    store.dispatch({ type: 'newGame', board: next, mode: 'shared', now: now() });
    board.focus();
  },
  async solve(next) {
    const answer = await solver.solve(next, { budgetMs: OPTIMUM_BUDGET_MS, waitForTables: true });
    return answer.status === 'solved' && answer.optimal ? answer.moves : undefined;
  },
});
const pictureDialog = createPictureDialog({
  choose(picture) {
    choosePicture(picture);
  },
  showNumbers(numbers) {
    settings = { ...settings, numbers };
    saveSettings(settings);
    board.showPicture(shownPicture, numbers);
  },
  async usePhoto(file) {
    const photo = await squarePhoto(file);
    if (photo === undefined) return 'This file could not be read as a picture.';
    setPhoto(photo);
    choosePicture('photo');
    return (await savePhoto(photos, photo))
      ? 'Your photo is on the tiles.'
      : 'Your photo is on the tiles, but this browser cannot keep it after a reload.';
  },
  async forgetPhoto() {
    const forgotten = await deletePhoto(photos);
    setPhoto(undefined);
    if (settings.picture === 'photo') choosePicture('none');
    return forgotten
      ? 'Your photo is forgotten.'
      : 'Your photo could not be removed from this browser. Clearing the site data removes it.';
  },
});
const live = createLiveRegion();
// Only the production build has sw.js; in development the dev server reloads modules itself. A game
// portal serves and caches the files itself, so inside its frame there is no worker (ADR-0010).
const offline = keepOffline(new URL('sw.js', document.baseURI).href, {
  container:
    import.meta.env.PROD && !embedded && 'serviceWorker' in navigator
      ? navigator.serviceWorker
      : undefined,
  reload() {
    location.reload();
  },
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') offline.check();
});
const assistant = createAssistant(solver);
header.holdBoard(board.element);
app.append(
  header.element,
  live.element,
  winDialog.element,
  recordsDialog.element,
  labDialog.element,
  pictureDialog.element,
  settingsDialog.element,
);

/** The picture on the tiles once it has loaded; undefined while they show numbers alone. */
let shownPicture: string | undefined;
const photos = browserPhotoStore();
/** The player's photo as an object URL, once read from IndexedDB or chosen. */
let photoUrl: string | undefined;
let photoRead: Promise<void> | undefined;
// Counts photos chosen or forgotten, so a slow read of the kept one cannot undo them.
let photoChanges = 0;

const pictureState = () => ({ ...settings, photo: photoUrl });

const setPhoto = (photo: Blob | undefined): void => {
  // The old URL would otherwise keep the old photo in memory until the page closes.
  if (photoUrl !== undefined) URL.revokeObjectURL(photoUrl);
  photoUrl = photo === undefined ? undefined : URL.createObjectURL(photo);
  photoChanges += 1;
  photoRead = Promise.resolve();
  pictureDialog.update(pictureState());
};

const readPhoto = (): Promise<void> => {
  if (photoRead === undefined) {
    const changes = photoChanges;
    photoRead = loadPhoto(photos).then((read) => {
      if (read.ok && changes === photoChanges) setPhoto(read.photo);
    });
  }
  return photoRead;
};

const choosePicture = (picture: PictureChoice): void => {
  settings = { ...settings, picture };
  saveSettings(settings);
  pictureDialog.update(pictureState());
  showPicture();
};
let peeking = false;
// Counts choices, so a slow picture that loads after the player chose another is dropped.
let pictureChoices = 0;

const setPeek = (on: boolean): void => {
  peeking = on && shownPicture !== undefined;
  board.peek(peeking);
  header.showPeek(shownPicture !== undefined, peeking);
};

/**
 * Puts the chosen picture on the tiles once the browser has it. Until then, and if it cannot be
 * loaded (offline, for example), the tiles keep their numbers, so the game stays playable.
 */
function showPicture(): void {
  const { picture } = settings;
  pictureChoices += 1;
  const choice = pictureChoices;
  const current = (): boolean => choice === pictureChoices;
  const shown = (url: string | undefined): void => {
    shownPicture = url;
    // Read now, not at the choice: the player may have changed it while the picture loaded.
    board.showPicture(url, settings.numbers);
    setPeek(false);
  };
  if (picture === 'none') {
    shown(undefined);
    return;
  }
  const source =
    picture === 'photo' ? readPhoto().then(() => photoUrl) : Promise.resolve(pictureUrl(picture));
  void source.then(async (url) => {
    if (!current()) return;
    if (url === undefined) {
      // Cleared with the site data, or never kept because the browser refused.
      choosePicture('none');
      header.showNotice('Your photo is no longer in this browser, so the tiles show numbers.');
      return;
    }
    const image = new Image();
    image.src = url;
    const loaded = await image.decode().then(
      () => true,
      () => false,
    );
    if (!current()) return;
    shown(loaded ? url : undefined);
    if (!loaded) header.showNotice('The picture could not be loaded, so the tiles show numbers.');
  });
}

/** The optimum shown in the win dialog, kept for the shared result; it belongs to that game. */
let knownOptimum: { readonly game: GameState; readonly moves: number } | undefined;

const loadedRecords = loadRecords();
let records: Records = loadedRecords.ok ? loadedRecords.records : {};
let streak = loadStreak();

/** Records the win at once, then opens the dialog when the board has finished moving. */
const celebrate = (game: GameState, landed: Promise<void>): void => {
  const result = recordWin(records, game);
  if (result.counted) {
    records = result.records;
    if (game.day !== undefined) {
      // The calendar date: only the daily puzzle of today extends the streak.
      const extended = extendStreak(streak, game.day, Date.now());
      // A streak is only a count, so a failed save needs no notice beyond the records' one.
      if (extended !== undefined && extended !== streak) saveStreak(extended);
      streak = extended;
    }
    // The header's fewest moves may have changed with this win.
    show(game);
    if (!saveRecords(records)) header.showNotice('Best results cannot be saved in this browser.');
  }
  // The dialog waits for the last tile to land (ADR-0003); the 2022 game opened it seconds late.
  // If a new game started meanwhile, the dialog is no longer about the board on screen.
  void landed.then(() => {
    if (store.getState() !== game) return;
    const shareable = game.mode === 'daily' && !embedded;
    winDialog.show({ timeMs: game.accumulatedMs, moves: game.moves, result, shareable });
    // After show(), which clears the last game's optimum: this one may already be known.
    return assistant.optimum(game).then((moves) => {
      if (moves === undefined || store.getState() !== game) return;
      knownOptimum = { game, moves: moves.length };
      winDialog.showOptimum(moves.length);
    });
  });
};

/** The pause between moves of a replay: long enough to follow, short enough for 60 moves. */
const REPLAY_PAUSE_MS = 250;
const replayPause = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, REPLAY_PAUSE_MS));
let replaying: { readonly stop: () => void } | undefined;
let solving: { readonly stop: () => void } | undefined;
// True while the solver's own move is dispatched: the store listener tells it from the player's.
let solverMoving = false;

/** Plays the optimal solution from the starting board; the game itself stays solved. */
function playOptimum(): void {
  const game = store.getState();
  void assistant.optimum(game).then((moves) => {
    if (moves === undefined || store.getState() !== game) return;
    replaying?.stop();
    live.say(`Optimal solution, ${String(moves.length)} ${moves.length === 1 ? 'move' : 'moves'}.`);
    const playback = replay(game.start, moves, {
      show: (next) => board.render(next),
      wait: replayPause,
    });
    replaying = playback;
    void playback.finished.then((done) => {
      if (done) live.say('End of the optimal solution.');
    });
  });
}

/**
 * Passes on a link to the board this game started from, so whoever opens it plays the same puzzle
 * from the beginning. The share sheet confirms by itself; a copy needs a message.
 */
function shareGame(): void {
  const url = puzzleLink(store.getState().start, location.href);
  void share({ title: document.title, url }, browserShareEnv()).then((outcome) => {
    if (outcome === 'copied') header.showNotice('Puzzle link copied to the clipboard.');
    if (outcome === 'failed') header.showNotice(`Copy this link to share the puzzle: ${url}`);
  });
}

/**
 * Passes on the result of a daily game with a link to the page, where friends get the same board
 * from the Daily puzzle button. Only the optimum already shown is used: waiting for the solver
 * would take away the click that a share sheet needs.
 */
function shareResult(): Promise<string> {
  const game = store.getState();
  if (game.day === undefined) return Promise.resolve('');
  const optimum = knownOptimum?.game === game ? knownOptimum.moves : undefined;
  const { moves, assisted, accumulatedMs: timeMs } = game;
  const known = optimum === undefined ? {} : { optimum };
  const text = dailyResult({ day: game.day, timeMs, moves, assisted, ...known });
  const url = location.origin + location.pathname;
  return share({ title: document.title, text, url }, browserShareEnv()).then((outcome) => {
    if (outcome === 'copied') return 'Result copied to the clipboard.';
    return outcome === 'failed' ? `Copy your result to share it: ${text} ${url}` : '';
  });
}

/** The daily line follows the wall clock, so it is redrawn every second and on every change. */
const showDaily = (): void => {
  const { day } = store.getState();
  const wallClock = Date.now();
  header.showDaily(
    day === undefined ? '' : dailyStatus(day, utcDay(wallClock), msUntilNextDay(wallClock)),
  );
};
setInterval(showDaily, 1000);

const show = (state: GameState): void => {
  header.render(state, bestMoves(records, state));
  showDaily();
  const paused = state.status === 'paused';
  board.element.classList.toggle('is-paused', paused);
  // A paused board takes no moves, so it leaves the tab order and the accessibility tree too.
  board.element.inert = paused;
};
/**
 * Counts a hint, then shows it when the assistant has one. The worker may take a moment; if the
 * board changed or the game was paused meanwhile, the hint no longer applies and is dropped.
 */
function askHint(): void {
  const game = store.getState();
  if (game.status !== 'ready' && game.status !== 'playing') return;
  store.dispatch({ type: 'hint' });
  header.showHint('Looking for a hint…');
  void assistant.hint(game).then((hint) => {
    const current = store.getState();
    if (current.board !== game.board || current.status === 'paused') return;
    const text = hint === undefined ? 'No hint is available right now.' : describeHint(hint);
    board.showHint(hint?.tile);
    header.showHint(text);
    live.say(text);
  });
}

/**
 * Marks the game assisted, then plays the rest of a solution as ordinary moves, so the clock, the
 * move count and the win work as usual. Any change the solver did not make, or a pause, hands the
 * game back to the player at once (see the store listener).
 */
function solveForMe(): void {
  const game = store.getState();
  if (game.status !== 'ready' && game.status !== 'playing') return;
  store.dispatch({ type: 'assist' });
  header.showHint('Looking for a solution…');
  void assistant.solution(game).then((found) => {
    const current = store.getState();
    if (current.board !== game.board || current.status === 'paused') return;
    if (found === undefined) {
      header.showHint('No solution is available right now.');
      live.say('No solution is available right now.');
      return;
    }
    header.showHint('');
    const count = found.moves.length;
    live.say(
      `Solving in ${String(count)} ${count === 1 ? 'move' : 'moves'}. Move a tile or pause to take over.`,
    );
    // Stopped here, not on the click: two quick clicks would otherwise start two plays.
    solving?.stop();
    solving = playMoves(found.moves, {
      wait: replayPause,
      step(tile) {
        solverMoving = true;
        try {
          store.dispatch({ type: 'move', tile, now: now() });
        } finally {
          solverMoving = false;
        }
        return true;
      },
    });
  });
}

show(store.getState());
showPicture();
assistant.observe(store.getState());
void board.render(store.getState().board);
store.subscribe((next, prev, action) => {
  show(next);
  const said = announce(prev, next);
  if (said !== null) live.say(said);
  if (soundState() === 'on' && isMove(prev, next) && !playClick()) {
    soundFailed = true;
    showSound();
    header.showNotice('Sound is not available in this browser.');
  }
  // Once a game is played, its optimum is searched in the background; on 4×4 that also starts the
  // worker building its tables (ADR-0004). A visitor who only looks at the page pays for nothing.
  assistant.observe(next);
  // Any new board, such as a new game, ends a replay before it draws again.
  if (next.board !== prev.board) replaying?.stop();
  // The player's own move, undo, new game or pause takes the game back from the solver. Checked
  // here, not before the solver's next move: a pause and resume between two of its moves would
  // leave nothing to see then.
  if (!solverMoving && (next.board !== prev.board || next.status === 'paused')) solving?.stop();
  // A hint is about one board; any move, a new game or a pause ends it, and a peek with it.
  if (next.board !== prev.board || next.status === 'paused') {
    board.showHint(undefined);
    header.showHint('');
    if (peeking) setPeek(false);
  }
  // A new version of the game may take over now, between two games. The reload waits for the new
  // worker to activate, long after autosave has stored this change, so the same board comes back.
  if (action.type === 'newGame') offline.newGame();
  if (next.board === prev.board) return;
  const landed = board.render(next.board);
  if (next.status === 'solved' && prev.status !== 'solved') celebrate(next, landed);
});

startClock(store, (ms) => {
  header.showTime(ms);
});
startAutosave(store, () => {
  header.showNotice('Progress cannot be saved in this browser.');
});
bindInput(board.element, {
  move(tile) {
    store.dispatch({ type: 'move', tile, now: now() });
  },
  command(command) {
    if (command.type === 'hint') {
      askHint();
      return;
    }
    store.dispatch(
      command.type === 'slide'
        ? { type: 'slide', direction: command.direction, now: now() }
        : { type: command.type, now: now() },
    );
  },
});

header.showShare(!embedded);

if (linked !== undefined && !linked.ok) {
  header.showNotice(linkErrorNotice(linked.error));
} else if (linked === undefined && !restored.ok && restored.reason === 'corrupted') {
  header.showNotice('The saved game could not be read, so a new game has started.');
} else if (!loadedRecords.ok && loadedRecords.reason === 'corrupted') {
  header.showNotice('Your best results could not be read, so they start over.');
} else if (sound === undefined) {
  header.showNotice('Sound is not available in this browser.');
}
