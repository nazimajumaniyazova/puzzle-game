import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { openInPortal } from './portal';
import { stub } from './share-stub';

const SAVE_KEY = 'puzzle-game:save:v1';
/** The daily board of 2026-12-01, pinned in src/core/daily.test.ts. */
const DAILY_2026_12_01 = '4x4.AHKDMJIFBNCGLPOE';
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** The tile names a 4×4 board in link form should have, such as "7, row 1, column 2". */
const tileNames = (board: string): string[] => {
  const tiles = board.slice('4x4.'.length);
  return Array.from({ length: tiles.length }, (_, cell) => ({
    tile: ALPHABET.indexOf(tiles.charAt(cell)),
    cell,
  }))
    .filter(({ tile }) => tile !== 0)
    .map(
      ({ tile, cell }) =>
        `${String(tile)}, row ${String(Math.floor(cell / 4) + 1)}, column ${String((cell % 4) + 1)}`,
    )
    .sort();
};

const shownNames = async (page: Page): Promise<string[]> => {
  const names = await page
    .locator('.board button')
    .evaluateAll((tiles) => tiles.map((tile) => tile.getAttribute('aria-label') ?? ''));
  return names.sort();
};

const dailyLine = (page: Page) => page.locator('.daily');
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Solved!' });

/** A saved daily game of 2026-12-01, one move from solved: ArrowLeft slides 15 into place. */
async function seedNearlyWonDaily(page: Page): Promise<void> {
  const save = {
    version: 1,
    mode: 'daily',
    day: '2026-12-01',
    status: 'ready',
    start: '4x4.BCDEFGHIJKLMNOAP',
    board: '4x4.BCDEFGHIJKLMNOAP',
    past: [],
    future: [],
    moves: 0,
    accumulatedMs: 0,
    hints: 0,
    assisted: false,
  };
  await page.addInitScript(
    ({ key, value }) => {
      localStorage.setItem(key, value);
    },
    { key: SAVE_KEY, value: JSON.stringify(save) },
  );
}

test('everyone gets the same board on the same UTC day, with a countdown', async ({ page }) => {
  // 23:09:48 in Moscow and 06:09:48 in Los Angeles: the same day in UTC, so the same board.
  await page.clock.setFixedTime(new Date('2026-12-01T14:09:48Z'));
  await page.goto('./');
  await expect(dailyLine(page)).toBeHidden();

  await page.getByRole('button', { name: 'Daily puzzle' }).click();
  expect(await shownNames(page)).toEqual(tileNames(DAILY_2026_12_01));
  await expect(dailyLine(page)).toHaveText('Daily puzzle of 2026-12-01. The next one in 9:50:12.');

  // Past midnight UTC the game goes on, and the line says a new puzzle is out.
  await page.clock.setFixedTime(new Date('2026-12-02T00:00:01Z'));
  await expect(dailyLine(page)).toHaveText('Daily puzzle of 2026-12-01. A new one is ready.');
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(dailyLine(page)).toBeHidden();
});

test('a won daily puzzle shares its result', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-01T23:59:00Z'));
  await stub(page, { share: true, copy: true });
  await seedNearlyWonDaily(page);
  await page.goto('./');
  await expect(dailyLine(page)).toHaveText('Daily puzzle of 2026-12-01. The next one in 1:00.');

  await page.keyboard.press('ArrowLeft');
  // The optimum arrives from the worker; the result waits for it like the player would.
  await expect(dialog(page).getByRole('definition').nth(2)).toHaveText('1');
  await dialog(page).getByRole('button', { name: 'Share result' }).click();

  await expect
    .poll(() => page.evaluate(() => window.shared?.text))
    .toBe('Daily 2026-12-01: 0:00, 1 move (optimal 1)');
  expect(await page.evaluate(() => window.shared?.url)).toMatch(/\/puzzle-game\/$/);
  await expect(dialog(page)).toBeVisible();
});

test('without a share sheet the result is copied, and the dialog says so', async ({ page }) => {
  await stub(page, { share: false, copy: true });
  await seedNearlyWonDaily(page);
  await page.goto('./');
  await page.keyboard.press('ArrowLeft');
  await dialog(page).getByRole('button', { name: 'Share result' }).click();
  await expect(dialog(page).getByRole('status')).toHaveText('Result copied to the clipboard.');
  expect(await page.evaluate(() => window.copied)).toMatch(/^Daily 2026-12-01: 0:00, 1 move/);
});

test('a classic win has nothing to share', async ({ page }) => {
  await page.goto('./?p=3x3.BCDEFGHAI');
  await page.keyboard.press('ArrowLeft');
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'Share result' })).toBeHidden();
});

// ADR-0010: inside a game portal's frame, the link in the result would lead out of the portal.
test('inside a game portal’s frame a daily result has nothing to share', async ({
  page,
  context,
  baseURL,
  browserName,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-01T23:59:00Z'));
  await seedNearlyWonDaily(page);
  const game = await openInPortal(page, context, { baseURL, browserName });
  await game.getByRole('button', { name: '15, row 4, column 4' }).click();
  const won = game.getByRole('dialog', { name: 'Solved!' });
  await expect(won).toBeVisible();
  await expect(won.getByRole('button', { name: 'Share result' })).toBeHidden();
});
