import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const SAVE_KEY = 'puzzle-game:save:v1';
const RECORDS_KEY = 'puzzle-game:records:v1';
// 3×3 with the blank in the first cell and the tiles in order after it: many moves from solved.
const FAR = './?p=3x3.ABCDEFGHI';

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Solved!' });
const moves = (page: Page) => page.locator('.header').getByRole('definition').nth(1);

test('Solve for me plays a classic game to the end, and the win sets no record', async ({
  page,
}) => {
  // A saved classic game two moves from solved: the last row is blank, 7, 8.
  await page.addInitScript(
    ({ saveKey, board }) => {
      const save = {
        version: 1,
        mode: 'classic',
        status: 'ready',
        start: board,
        board,
        past: [],
        future: [],
        moves: 0,
        accumulatedMs: 0,
        hints: 0,
        assisted: false,
      };
      localStorage.setItem(saveKey, JSON.stringify(save));
    },
    { saveKey: SAVE_KEY, board: '3x3.BCDEFGAHI' },
  );
  await page.goto('./');
  await page.getByRole('button', { name: 'Solve for me' }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole('definition').nth(1)).toHaveText('2');
  await expect(dialog(page)).toContainText('Solve for me, do not set records.');
  expect(await page.evaluate((key) => localStorage.getItem(key), RECORDS_KEY)).toBeNull();
});

test('a pause hands the game back to the player', async ({ page }) => {
  await page.goto(FAR);
  await page.getByRole('button', { name: 'Solve for me' }).click();
  await expect(moves(page)).not.toHaveText('0');
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Resume' }).click();
  const made = await moves(page).textContent();
  // Several solver moves' worth of time: none comes.
  await page.waitForTimeout(1000);
  await expect(moves(page)).toHaveText(made ?? '');
  await expect(dialog(page)).toBeHidden();
});

test('a move by the player hands the game back too', async ({ page }) => {
  await page.goto(FAR);
  await page.getByRole('button', { name: 'Solve for me' }).click();
  await expect(moves(page)).not.toHaveText('0');
  // Undo is a change the solver did not make.
  await page.getByRole('button', { name: 'Undo' }).click();
  const made = await moves(page).textContent();
  await page.waitForTimeout(1000);
  await expect(moves(page)).toHaveText(made ?? '');
});
