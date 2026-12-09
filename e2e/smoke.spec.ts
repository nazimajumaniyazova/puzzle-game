import { expect, test } from '@playwright/test';

// The address GitHub Pages has served since 2022 now opens the new game.
test('the game page opens with a 4×4 board', async ({ page }) => {
  await page.goto('./');
  await expect(page).toHaveTitle('Sliding Puzzle');
  await expect(page.getByRole('group', { name: 'Board, 4 by 4' }).getByRole('button')).toHaveCount(
    15,
  );
});
