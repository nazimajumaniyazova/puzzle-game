import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

// 4×4, one move from solved: the last row is 13, 14, blank, 15.
const NEAR_SOLVED = './?p=4x4.BCDEFGHIJKLMNOAP';

const board = (page: Page): Locator => page.getByRole('group', { name: /^Board/ });
const tile = (page: Page, n: number): Locator => page.locator(`.board [data-tile="${String(n)}"]`);
const style = (locator: Locator, property: 'backgroundImage' | 'backgroundPosition' | 'color') =>
  locator.evaluate((node, name) => getComputedStyle(node)[name], property);

const choose = async (page: Page, name: string | RegExp): Promise<void> => {
  await page.getByRole('button', { name: 'Picture' }).click();
  await page.getByRole('radio', { name }).check();
  await page.getByRole('button', { name: 'Close' }).click();
};

test('a painting is cut across the tiles and stays after a reload', async ({ page }) => {
  await page.goto(NEAR_SOLVED);
  await expect(page.getByRole('button', { name: 'Peek' })).toBeHidden();
  await choose(page, /The Great Wave/);
  await expect(board(page)).toHaveClass(/has-picture/);
  expect(await style(tile(page, 1), 'backgroundImage')).toContain('pictures/great-wave.webp');
  // Tile 1 carries the top left corner and tile 15 the third column of the last row.
  expect(await style(tile(page, 1), 'backgroundPosition')).toBe('0% 0%');
  expect(await style(tile(page, 15), 'backgroundPosition')).toMatch(/^66\.66\d*% 100%$/);
  await expect(tile(page, 1)).toHaveText('1');

  await page.reload();
  await expect(board(page)).toHaveClass(/has-picture/);
  await page.getByRole('button', { name: 'Picture' }).click();
  await expect(page.getByRole('radio', { name: /The Great Wave/ })).toBeChecked();
});

test('numbers on the picture can be hidden and the tiles keep their names', async ({ page }) => {
  // The picture arrives late, so the numbers are turned off while it is still loading.
  await page.route('**/pictures/irises.webp', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });
  await page.goto(NEAR_SOLVED);
  await page.getByRole('button', { name: 'Picture' }).click();
  await page.getByRole('radio', { name: /Irises/ }).check();
  await page.getByRole('checkbox', { name: 'Show numbers on the picture' }).uncheck();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(board(page)).toHaveClass(/hides-numbers/);
  expect(await style(tile(page, 1), 'color')).toBe('rgba(0, 0, 0, 0)');
  await expect(page.getByRole('button', { name: '1, row 1, column 1' })).toBeVisible();

  await choose(page, 'Numbers only');
  await expect(board(page)).not.toHaveClass(/has-picture/);
  await expect(page.getByRole('button', { name: 'Peek' })).toBeHidden();
});

test('Peek shows the whole picture until the next move', async ({ page }) => {
  await page.goto(NEAR_SOLVED);
  await choose(page, /Boating/);
  const peek = page.getByRole('button', { name: 'Peek' });
  await peek.click();
  await expect(peek).toHaveAttribute('aria-pressed', 'true');
  await expect(board(page)).toHaveClass(/is-peeking/);
  // Choosing a picture is not a move: the game goes on from where it was.
  await expect(page.getByRole('definition').nth(1)).toHaveText('0');
  await tile(page, 14).focus();
  await page.keyboard.press('ArrowRight');
  await expect(board(page)).not.toHaveClass(/is-peeking/);
  await expect(peek).toHaveAttribute('aria-pressed', 'false');
});

test('a picture that cannot load leaves the numbers and says why', async ({ page }) => {
  await page.route('**/pictures/wheat-field.webp', (route) => route.abort());
  await page.goto(NEAR_SOLVED);
  await choose(page, /Wheat Field/);
  await expect(page.getByRole('status')).toHaveText(
    'The picture could not be loaded, so the tiles show numbers.',
  );
  await expect(board(page)).not.toHaveClass(/has-picture/);
});
