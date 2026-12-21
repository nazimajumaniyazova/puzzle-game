import type { BrowserContext, FrameLocator, Page } from '@playwright/test';

/** A page of another origin, standing in for a game portal. */
const PORTAL = 'http://localhost:4199/';

/**
 * Opens the game inside a frame on another origin, as a game portal shows it, and returns the
 * frame. `query` is added to the game's address, such as `?p=…` for a puzzle link.
 */
export async function openInPortal(
  page: Page,
  context: BrowserContext,
  game: {
    readonly baseURL: string | undefined;
    readonly browserName: string;
    readonly query?: string;
  },
): Promise<FrameLocator> {
  // Chrome loads localhost into another origin's page only with this permission; WebKit has no
  // such check. WebKit also refuses some ports, such as 9, so the portal uses an ordinary one.
  if (game.browserName === 'chromium') await context.grantPermissions(['local-network-access']);
  await page.route(PORTAL, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<iframe src="${String(game.baseURL)}${game.query ?? ''}" width="1000" height="700"></iframe>`,
    }),
  );
  await page.goto(PORTAL);
  return page.frameLocator('iframe');
}
