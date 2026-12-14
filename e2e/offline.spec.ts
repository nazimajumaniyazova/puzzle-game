import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

// The other specs block service workers (playwright.config.ts); these are about one.
test.use({ serviceWorkers: 'allow' });

// 4×4, one move from solved: the last row is 13, 14, blank, 15.
const NEAR_SOLVED = './?p=4x4.BCDEFGHIJKLMNOAP';

const moves = (page: Page) => page.getByRole('definition').nth(1);

/** Resolves once the service worker answers the page's requests. */
const controlled = (page: Page) =>
  page.waitForFunction(() => navigator.serviceWorker.controller !== null);

test('after one visit the game loads and plays offline, with its picture and solver', async ({
  page,
  context,
}) => {
  await page.goto(NEAR_SOLVED);
  await controlled(page);
  // Chosen online, so the worker keeps the picture for later.
  await page.getByRole('button', { name: 'Picture' }).click();
  await page.getByRole('radio', { name: /Irises/ }).check();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('.board')).toHaveClass(/has-picture/);
  await page.keyboard.press('ArrowRight');
  await expect(moves(page)).toHaveText('1');

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('group', { name: 'Board, 4 by 4' })).toBeVisible();
  await expect(page.locator('.board')).toHaveClass(/has-picture/);
  // No notice that the picture failed (WebKit may still say it has no sound).
  await expect(page.getByRole('status')).not.toContainText('picture');
  // Autosave keeps a game in progress as paused.
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  // The win dialog asks the solver worker for the optimum, so the worker loaded offline too.
  const dialog = page.getByRole('dialog', { name: 'Solved!' });
  await expect(dialog.getByRole('definition').nth(2)).toHaveText('1');
});

test('a new version waits while a game is played and takes over at the next one', async ({
  page,
}) => {
  await page.goto(NEAR_SOLVED);
  await controlled(page);
  await page.keyboard.press('ArrowRight');
  await page.evaluate(() => Reflect.set(window, 'beforeUpdate', true));

  // A release changes sw.js. The browser installs a worker from another URL in the same way, and
  // the test cannot change the file the server sends (page.route does not see a worker's script).
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('sw.js?release=next');
  });
  const waiting = () =>
    page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      return registration?.waiting?.scriptURL ?? '';
    });
  await expect.poll(waiting).toMatch(/sw\.js\?release=next$/);

  // Mid-game nothing changes: the same page goes on.
  await page.keyboard.press('ArrowRight');
  await expect(moves(page)).toHaveText('2');
  expect(await page.evaluate(() => 'beforeUpdate' in window)).toBe(true);

  const reloaded = page.waitForEvent('load');
  await page.getByRole('button', { name: 'New game' }).click();
  await reloaded;
  expect(await page.evaluate(() => 'beforeUpdate' in window)).toBe(false);
  await expect(moves(page)).toHaveText('0');
  const active = await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL);
  expect(active).toMatch(/sw\.js\?release=next$/);
});
