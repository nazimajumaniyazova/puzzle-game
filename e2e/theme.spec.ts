import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

// --color-bg in tokens.css: light-dark(#f4f7f8, #252525).
const LIGHT_BG = 'rgb(244, 247, 248)';
const DARK_BG = 'rgb(37, 37, 37)';

const background = (page: Page): Promise<string> =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test('follows the system theme until one is chosen', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('./next.html');
  await expect(page.getByLabel('Theme')).toHaveValue('system');
  expect(await background(page)).toBe(LIGHT_BG);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await background(page)).toBe(DARK_BG);
});

test('a chosen theme wins over the system and survives a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./next.html');
  await page.getByLabel('Theme').selectOption('light');
  expect(await background(page)).toBe(LIGHT_BG);
  await page.reload();
  await expect(page.getByLabel('Theme')).toHaveValue('light');
  expect(await background(page)).toBe(LIGHT_BG);
});

// Choosing a theme must not end the game, unlike the Size menu would if it started one.
test('choosing a theme keeps the game', async ({ page }) => {
  await page.goto('./next.html?p=4x4.BCDEFGHIJKLMNOAP');
  await page.keyboard.press('ArrowRight');
  await page.getByLabel('Theme').selectOption('dark');
  await expect(page.getByRole('definition').nth(1)).toHaveText('1');
});
