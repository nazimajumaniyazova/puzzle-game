import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const SAVE_KEY = 'puzzle-game:save:v1';

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Best results' });

test('says there are no records before the first win, and closes back to its button', async ({
  page,
}) => {
  await page.goto('./');
  // From the keyboard: Safari does not focus a button on click, so a click leaves nothing to
  // return to.
  await page.getByRole('button', { name: 'Records' }).focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toContainText('No records yet.');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Records' })).toBeFocused();
});

test('shows a classic win by size, with games counted', async ({ page }) => {
  // A saved classic game one move from solved: puzzle links set no records.
  await page.addInitScript((key) => {
    const board = '3x3.BCDEFGHAI';
    const save = {
      ...{ version: 1, mode: 'classic', status: 'ready', start: board, board },
      ...{ past: [], future: [], moves: 0, accumulatedMs: 5000, hints: 0, assisted: false },
    };
    localStorage.setItem(key, JSON.stringify(save));
  }, SAVE_KEY);
  await page.goto('./');
  await page.keyboard.press('ArrowLeft');
  await page
    .getByRole('dialog', { name: 'Solved!' })
    .getByRole('button', { name: 'Close' })
    .click();

  await page.getByRole('button', { name: 'Records' }).click();
  const table = dialog(page).getByRole('table', { name: 'Classic' });
  await expect(table.getByRole('columnheader')).toHaveText([
    'Size',
    'Best time',
    'Fewest moves',
    'Solved',
  ]);
  await expect(table.getByRole('row', { name: /3×3/ }).getByRole('cell')).toHaveText([
    '0:05',
    '1',
    '1',
  ]);
  await expect(dialog(page).getByRole('table', { name: 'Daily puzzle' })).toHaveCount(0);
});
