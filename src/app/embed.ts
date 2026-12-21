/** The two windows that tell whether a page is shown inside another page's frame. */
export interface FrameWindows {
  readonly self: unknown;
  readonly top: unknown;
}

/**
 * True when the page runs inside a frame, as on a game portal. There a link built from the page's
 * address leads to the portal's copy of the game files rather than to the portal, and the portal
 * serves and caches the files itself, so sharing and the offline worker are left out (ADR-0010).
 */
export function isEmbedded(windows: FrameWindows = window): boolean {
  return windows.top !== null && windows.self !== windows.top;
}
