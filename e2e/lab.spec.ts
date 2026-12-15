import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const lab = (page: Page) => page.getByRole('dialog', { name: 'Lab' });
const verdict = (page: Page) => lab(page).getByRole('status').first();
const cell = (page: Page, name: string) => lab(page).getByRole('button', { name, exact: true });

async function openLink(page: Page, text: string): Promise<void> {
  await lab(page).getByLabel('Puzzle link').fill(text);
  await lab(page).getByRole('button', { name: 'Open' }).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Lab' }).click();
  await expect(lab(page)).toBeVisible();
});

test('explains why a board cannot be solved, and a swap fixes it', async ({ page }) => {
  // Tiles 1 and 2 swapped on the solved 3×3: the board the 2022 game could deal.
  await openLink(page, '3x3.CBDEFGHIA');
  await expect(verdict(page)).toHaveText('1 inversion, the width is odd: 1 is odd: not solvable.');
  await expect(lab(page).getByRole('button', { name: 'Play this board' })).toBeHidden();

  await cell(page, '2, row 1, column 1').click();
  await expect(cell(page, '2, row 1, column 1')).toHaveAttribute('aria-pressed', 'true');
  await cell(page, '1, row 1, column 2').click();
  await expect(cell(page, '2, row 1, column 2')).toBeFocused();
  await expect(verdict(page)).toHaveText(
    '0 inversions, the width is odd: 0 is even: solvable. It is already solved.',
  );
});

test('reads a whole link and works the even-width rule through', async ({ page }) => {
  await openLink(page, 'https://example.com/puzzle-game/?p=4x4.BCDEFGHIJKLMNOAP&x=1');
  await expect(verdict(page)).toHaveText(
    '0 inversions, the blank is in row 1 from the bottom, the width is even: 0 + 1 = 1, odd: solvable.',
  );
  // Swapping the blank with a neighbor is a move, so the board stays solvable for a new reason.
  await cell(page, 'Blank, row 4, column 3').click();
  await cell(page, '11, row 3, column 3').click();
  await expect(verdict(page)).toHaveText(
    '3 inversions, the blank is in row 2 from the bottom, the width is even: 3 + 2 = 5, odd: solvable.',
  );
});

test('says when the text is not a puzzle link', async ({ page }) => {
  await openLink(page, 'hello');
  await expect(verdict(page)).toHaveText('This is not a puzzle link.');
});

test('finds the shortest solution and plays the board', async ({ page }) => {
  await openLink(page, '3x3.BCDEFGHAI');
  await lab(page).getByRole('button', { name: 'Find the shortest solution' }).click();
  await expect(lab(page).locator('.lab-solution')).toHaveText('Shortest solution, 1 move: 8.');

  await lab(page).getByRole('button', { name: 'Play this board' }).click();
  await expect(lab(page)).toBeHidden();
  await page.keyboard.press('ArrowLeft');
  const won = page.getByRole('dialog', { name: 'Solved!' });
  await expect(won).toContainText('Games from a puzzle link');
});

test('a new size starts from the solved board', async ({ page }) => {
  await lab(page).getByLabel('Size').selectOption('2');
  await expect(lab(page).locator('.lab-board button')).toHaveCount(4);
  await expect(verdict(page)).toContainText('It is already solved.');
});

test('time in the Lab does not count as play time', async ({ page }) => {
  // A fixed board, because on a random one with the blank bottom right no arrow key moves a tile.
  // 3×3 with the last row blank, 7, 8: ArrowLeft moves 7 and starts the game without solving it.
  await page.goto('./?p=3x3.BCDEFGAHI');
  await page.locator('.board').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('button', { name: '7, row 3, column 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Lab' }).click();
  await lab(page).getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
});
