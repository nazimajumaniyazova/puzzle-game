import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { stub } from './share-stub';

const tiles = (page: Page): Promise<string[]> => page.locator('.board > *').allTextContents();

test('a shared link starts the same puzzle from the beginning', async ({ page }) => {
  await stub(page, { share: true, copy: true });
  await page.goto('./');
  const start = await tiles(page);
  // A move first: the link gives the starting board, not the current one.
  await page.locator('.board').focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await page.getByRole('button', { name: 'Share puzzle' }).click();

  await expect.poll(() => page.evaluate(() => window.shared?.url)).toMatch(/\?p=4x4\./);
  const url = await page.evaluate(() => window.shared?.url ?? '');
  expect(await page.evaluate(() => window.copied)).toBeUndefined();

  await page.goto(url);
  expect(await tiles(page)).toEqual(start);
  await expect(page.getByRole('status')).not.toContainText('link');
});

test('without a share sheet the link is copied, and the page says so', async ({ page }) => {
  await stub(page, { share: false, copy: true });
  await page.goto('./');
  await page.getByRole('button', { name: 'Share puzzle' }).click();
  await expect(page.getByRole('status')).toHaveText('Puzzle link copied to the clipboard.');
  expect(await page.evaluate(() => window.copied)).toMatch(/\/puzzle-game\/\?p=4x4\./);
});

test('when copying fails, the page shows the link to copy by hand', async ({ page }) => {
  await stub(page, { share: false, copy: false });
  await page.goto('./');
  await page.getByRole('button', { name: 'Share puzzle' }).click();
  await expect(page.getByRole('status')).toHaveText(
    /^Copy this link to share the puzzle: http.*\?p=4x4\./,
  );
});

test.describe('a link that cannot be played starts a new game and says why', () => {
  for (const [name, board, text] of [
    ['unsolvable', '3x3.CBDEFGHIA', 'The board in this puzzle link cannot be solved'],
    ['solved', '3x3.BCDEFGHIA', 'The board in this puzzle link is already solved'],
  ] as const) {
    test(name, async ({ page }) => {
      await page.goto(`./?p=${board}`);
      await expect(page.getByRole('status')).toHaveText(`${text}, so a new game has started.`);
      await expect(page.locator('.board .tile')).toHaveCount(15);
    });
  }
});
