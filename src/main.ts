import { restoreGame, startAutosave } from './app/autosave';
import { startClock } from './app/clock';
import { createStore } from './app/store';
import type { GameState } from './core/index';
import { createGame, createRng, createShuffled, decodePuzzle, gameReducer } from './core/index';
import { bindInput, createBoardView, createHeader } from './ui/index';

// One clock for actions, the on-screen timer and autosave: performance.now() is monotonic.
const now = (): number => performance.now();
// The core takes randomness only through a seed; the page picks a fresh one for each game.
const randomSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
const shuffled = (size: number) => createShuffled(size, size, createRng(randomSeed()));

const app = document.querySelector('#app');
if (app === null) throw new Error('next.html has no #app element');

// A puzzle link (?p=4x4.…) wins over the saved game. The parameter is removed at once, so a
// reload continues the saved game instead of starting the link again.
const link = new URLSearchParams(location.search).get('p');
if (link !== null) history.replaceState(null, '', location.pathname);
const linked = link === null ? undefined : decodePuzzle(link);
const restored = restoreGame();

const initialGame = (): GameState => {
  if (linked?.ok) return createGame(linked.state, 'shared');
  return restored.ok ? restored.state : createGame(shuffled(4), 'classic');
};
const store = createStore(gameReducer, initialGame());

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
bindInput(board.element, {
  move(tile) {
    store.dispatch({ type: 'move', tile, now: now() });
  },
  command(command) {
    store.dispatch(
      command.type === 'slide'
        ? { type: 'slide', direction: command.direction, now: now() }
        : { type: command.type, now: now() },
    );
  },
});

if (linked !== undefined && !linked.ok) {
  header.showNotice('This puzzle link is broken, so a new game has started.');
} else if (linked === undefined && !restored.ok && restored.reason === 'corrupted') {
  header.showNotice('The saved game could not be read, so a new game has started.');
}
