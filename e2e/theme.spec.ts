import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

// --color-bg in tokens.css: light-dark(#f5f3ff, #0f172a).
const LIGHT_BG = 'rgb(245, 243, 255)';
const DARK_BG = 'rgb(15, 23, 42)';

const background = (page: Page): Promise<string> =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test('follows the system theme until one is chosen', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('./');
  await expect(page.getByLabel('Theme')).toHaveValue('system');
  expect(await background(page)).toBe(LIGHT_BG);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await background(page)).toBe(DARK_BG);
});

test('a chosen theme wins over the system and survives a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Theme').selectOption('light');
  expect(await background(page)).toBe(LIGHT_BG);
  await page.reload();
  await expect(page.getByLabel('Theme')).toHaveValue('light');
  expect(await background(page)).toBe(LIGHT_BG);
});

test('after Settings close, the arrow keys move tiles again', async ({ page }) => {
  await page.goto('./?p=4x4.BCDEFGHIJKLMNOAP');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Theme').selectOption('dark');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('dialog', { name: 'Solved!' })).toBeVisible();
});

// Only changing the board size starts a new game.
test('choosing a theme keeps the game', async ({ page }) => {
  await page.goto('./?p=4x4.BCDEFGHIJKLMNOAP');
  await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Theme').selectOption('dark');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('definition').nth(1)).toHaveText('1');
});
