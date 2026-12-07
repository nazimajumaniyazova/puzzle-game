/**
 * DOM layer: rendering, animation, input, dialogs and sound.
 */
export type { BoardView } from './board';
export { createBoardView } from './board';
export type { HeaderActions, HeaderView, SoundState } from './header';
export { createHeader } from './header';
export type { InputHandlers } from './input';
export { bindInput } from './input';
export type { Command } from './input-map';
export { createSound, isMove } from './sound';
export { createWinDialog } from './win-dialog';
