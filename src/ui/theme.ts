/** 'system' follows the operating system's light or dark setting. */
export type Theme = 'system' | 'light' | 'dark';

export const THEMES: readonly Theme[] = ['system', 'light', 'dark'];

/**
 * Shows the page in `theme`. tokens.css picks colors with light-dark(), so a theme is only the
 * color-scheme that data-theme sets; without the attribute the page follows the system.
 */
export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  if (theme === 'system') delete root.dataset['theme'];
  else root.dataset['theme'] = theme;
}
