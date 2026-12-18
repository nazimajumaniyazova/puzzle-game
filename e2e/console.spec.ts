import { expect, test } from '@playwright/test';

// Old issue 11: the 2022 game left console.log calls behind. ESLint's no-console rule stops new
// ones in the source; this test also catches what the browser logs, such as uncaught errors.

// With the service worker, as players have it; blocked, Playwright logs a warning of its own.
test.use({ serviceWorkers: 'allow' });

test('a whole game writes nothing to the console', async ({ page }) => {
  const messages: string[] = [];
  page.on('console', (message) => messages.push(`${message.type()}: ${message.text()}`));
  page.on('pageerror', (error) => messages.push(`uncaught: ${error.message}`));

  // 4×4, one move from solved: the last row is 13, 14, blank, 15.
  await page.goto('./next.html?p=4x4.BCDEFGHIJKLMNOAP');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+Shift+z');
  await page.keyboard.press('Control+z');
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Theme').selectOption('light');
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowLeft');
  await page.getByRole('button', { name: 'Play again' }).click();
  await page.locator('.header').getByLabel('Size').selectOption('3');
  await expect(page.getByRole('group', { name: 'Board, 3 by 3' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('group', { name: 'Board, 3 by 3' })).toBeVisible();

  expect(messages).toEqual([]);
});
