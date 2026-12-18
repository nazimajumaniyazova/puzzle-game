/** The tile colors a player can pick in Settings; tokens.css has a --color-tile for each. */
export const TILE_COLORS = ['Violet', 'Ocean', 'Rose'] as const;
export type TileColor = (typeof TILE_COLORS)[number];

/** Colors the tiles: tokens.css picks --color-tile by the data-color attribute on <html>. */
export function applyTileColor(
  color: TileColor,
  root: HTMLElement = document.documentElement,
): void {
  root.dataset['color'] = color;
}
