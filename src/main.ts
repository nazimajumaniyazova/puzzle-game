import { restoreGame, startAutosave } from './app/autosave';
import { startClock } from './app/clock';
import { createStore } from './app/store';
import type { GameState } from './core/index';
import { createGame, createRng, createShuffled, gameReducer } from './core/index';
import { createBoardView, createHeader } from './ui/index';

// One clock for actions, the on-screen timer and autosave: performance.now() is monotonic.
const now = (): number => performance.now();
// The core takes randomness only through a seed; the page picks a fresh one for each game.
const randomSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
const shuffled = (size: number) => createShuffled(size, size, createRng(randomSeed()));

const app = document.querySelector('#app');
if (app === null) throw new Error('next.html has no #app element');

const restored = restoreGame();
const store = createStore(
  gameReducer,
  restored.ok ? restored.state : createGame(shuffled(4), 'classic'),
);

const header = createHeader({
  newGame(size) {
    store.dispatch({ type: 'newGame', board: shuffled(size), mode: 'classic', now: now() });
  },
  undo() {
    store.dispatch({ type: 'undo', now: now() });
  },
  redo() {
    store.dispatch({ type: 'redo', now: now() });
  },
  togglePause() {
    const type = store.getState().status === 'paused' ? 'resume' : 'pause';
    store.dispatch({ type, now: now() });
  },
});
const board = createBoardView();
app.append(header.element, board.element);

const show = (state: GameState): void => {
  header.render(state);
  board.element.classList.toggle('is-paused', state.status === 'paused');
};
show(store.getState());
void board.render(store.getState().board);
store.subscribe((next, prev) => {
  show(next);
  if (next.board !== prev.board) void board.render(next.board);
});

startClock(store, (ms) => {
  header.showTime(ms);
});
startAutosave(store, () => {
  header.showNotice('Progress cannot be saved in this browser.');
});
if (!restored.ok && restored.reason === 'corrupted') {
  header.showNotice('The saved game could not be read, so a new game has started.');
}
