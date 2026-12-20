import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const SAVE_KEY = 'puzzle-game:save:v1';

/** The board's cells in DOM order, the blank as an empty string. */
const order = (page: Page): Promise<string[]> =>
  page.locator('.board > *').evaluateAll((nodes) => nodes.map((node) => node.textContent));

test('starts with no time, no moves and nothing to undo', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('definition').first()).toHaveText('0:00');
  await expect(page.getByRole('definition').nth(1)).toHaveText('0');
  for (const name of ['Undo', 'Redo', 'Pause']) {
    await expect(page.getByRole('button', { name })).toHaveAttribute('aria-disabled', 'true');
  }
});

test('changing the size starts a fresh board immediately', async ({ page }) => {
  await page.goto('./');
  await page.locator('.board .tile[aria-disabled="false"]').first().click();
  await page.locator('.header').getByLabel('Size').selectOption('3');
  const board = page.getByRole('group', { name: 'Board, 3 by 3' });
  await expect(board.getByRole('button')).toHaveCount(8);
  await expect(page.getByRole('definition').nth(1)).toHaveText('0');
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveAttribute('aria-disabled', 'true');
});

test('restores the game after a reload', async ({ page }) => {
  await page.goto('./');
  await page.locator('.header').getByLabel('Size').selectOption('5');
  const before = await order(page);
  await page.reload();
  await expect(page.getByRole('group', { name: 'Board, 5 by 5' })).toBeVisible();
  expect(await order(page)).toEqual(before);
  await expect(page.locator('.header').getByLabel('Size')).toHaveValue('5');
});

test('says when progress cannot be saved, and the game goes on', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError');
    };
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByRole('status')).toHaveText('Progress cannot be saved in this browser.');
  await expect(page.locator('.board .tile')).toHaveCount(15);
});

test('starts a new game when the save is corrupted, and says so', async ({ page }) => {
  await page.addInitScript((key) => {
    localStorage.setItem(key, '{"version":1,');
  }, SAVE_KEY);
  await page.goto('./');
  await expect(page.getByRole('status')).toHaveText(
    'The saved game could not be read, so a new game has started.',
  );
  await expect(page.locator('.board .tile')).toHaveCount(15);
});

// Opening the page again must not show a faded board that waits for Resume (#153).
test('a game restored on opening takes a move at once', async ({ page }) => {
  // Two moves from solved: 14 and 15 are each one place to the right of home.
  await page.goto('./?p=4x4.BCDEFGHIJKLMNAOP');
  await page.getByRole('button', { name: '14, row 4, column 3' }).click();
  await expect(page.getByRole('definition').nth(1)).toHaveText('1');
  await page.reload();

  await expect(page.getByRole('button', { name: 'Resume' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveAttribute(
    'aria-disabled',
    'false',
  );
  await page.getByRole('button', { name: '14, row 4, column 2' }).click();
  await expect(page.getByRole('definition').nth(1)).toHaveText('2');
  await expect(page.getByRole('button', { name: 'Pause' })).toHaveAttribute(
    'aria-disabled',
    'false',
  );
});
