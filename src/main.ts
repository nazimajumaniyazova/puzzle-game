import { createStore } from './app/store';
import { createGame, createRng, createShuffled, gameReducer } from './core/index';
import { createBoardView } from './ui/index';

// The core takes randomness only through a seed; the page picks a fresh one for each game.
const randomSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;

const app = document.querySelector('#app');
if (app === null) throw new Error('next.html has no #app element');

const store = createStore(
  gameReducer,
  createGame(createShuffled(4, 4, createRng(randomSeed())), 'classic'),
);
const board = createBoardView();
app.append(board.element);
void board.render(store.getState().board);
store.subscribe((next, prev) => {
  if (next.board !== prev.board) void board.render(next.board);
});
