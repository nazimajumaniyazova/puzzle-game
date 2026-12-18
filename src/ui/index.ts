/**
 * DOM layer: rendering, animation, input, dialogs and sound.
 */
export { announce, createLiveRegion, describeHint } from './announce';
export type { BoardView } from './board';
export { createBoardView } from './board';
export { dailyResult, dailyStatus, linkErrorNotice } from './format';
export type { HeaderActions, HeaderView, SoundState } from './header';
export { createHeader } from './header';
export type { InputHandlers } from './input';
export { bindInput } from './input';
export type { Command } from './input-map';
export { createLabDialog } from './lab-dialog';
export { squarePhoto } from './photo-crop';
export { createPictureDialog } from './picture-dialog';
export type { PictureChoice } from './pictures';
export { pictureUrl } from './pictures';
export { createRecordsDialog } from './records-dialog';
export type { SettingsDialogView } from './settings-dialog';
export { createSettingsDialog } from './settings-dialog';
export { createSound, isMove } from './sound';
export type { Theme } from './theme';
export { applyTheme, THEMES } from './theme';
export type { TileColor } from './tile-color';
export { applyTileColor, TILE_COLORS } from './tile-color';
export { createWinDialog } from './win-dialog';
