import { expect, test } from '@playwright/test';

// 4×4, one move from solved: the last row is 13, 14, blank, 15, so the hint is 15.
const NEAR_SOLVED = './?p=4x4.BCDEFGHIJKLMNOAP';
const HINT = 'Hint: move 15, an optimal move.';

test('a hint marks the next tile, says why, and ends with the next move', async ({ page }) => {
  await page.goto(NEAR_SOLVED);
  await page.getByRole('button', { name: 'Hint' }).click();
  await expect(page.locator('.tile.is-hinted')).toHaveText('15');
  await expect(page.locator('.hint')).toHaveText(HINT);
  await expect(page.locator('#app > .visually-hidden[aria-live="polite"]')).toHaveText(HINT);

  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('dialog', { name: 'Solved!' })).toBeVisible();
  await expect(page.locator('.tile.is-hinted')).toHaveCount(0);
  await expect(page.locator('.hint')).toBeEmpty();
});

test('H asks for a hint from the keyboard', async ({ page }) => {
  await page.goto(NEAR_SOLVED);
  await page.keyboard.press('h');
  await expect(page.locator('.hint')).toHaveText(HINT);
});

test('a pause hides the hint', async ({ page }) => {
  // 3×3, two moves from solved: the last row is blank, 7, 8.
  await page.goto('./?p=3x3.BCDEFGAHI');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('h');
  await expect(page.locator('.tile.is-hinted')).toHaveText('8');
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.locator('.tile.is-hinted')).toHaveCount(0);
  await expect(page.locator('.hint')).toBeEmpty();
});
