import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

// 4×4, one move from solved: the blank is third in the last row, between tiles 14 and 15.
const NEAR_SOLVED = './?p=4x4.BCDEFGHIJKLMNOAP';

/** The last row of the board in DOM order, the blank as an empty string. */
const lastRow = async (page: Page): Promise<string[]> =>
  (await page.locator('.board > *').allTextContents()).slice(12);

const moves = (page: Page) => page.getByRole('definition').nth(1);
const tile = (page: Page, n: number) => page.locator(`.board .tile[data-tile="${String(n)}"]`);

test.beforeEach(async ({ page }) => {
  await page.goto(NEAR_SOLVED);
  await expect(page.getByRole('group', { name: 'Board, 4 by 4' })).toBeVisible();
});

test('a click moves the tiles between it and the blank, one move per tile', async ({ page }) => {
  await tile(page, 13).click();
  expect(await lastRow(page)).toEqual(['', '13', '14', '15']);
  await expect(moves(page)).toHaveText('2');
});

test('arrows and WASD slide the tile in their direction', async ({ page }) => {
  await page.keyboard.press('ArrowRight');
  expect(await lastRow(page)).toEqual(['13', '', '14', '15']);
  await page.keyboard.press('a');
  expect(await lastRow(page)).toEqual(['13', '14', '', '15']);
});

test('Ctrl+Z undoes and Ctrl+Shift+Z redoes', async ({ page }) => {
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Control+z');
  expect(await lastRow(page)).toEqual(['13', '14', '', '15']);
  await page.keyboard.press('Control+Shift+z');
  expect(await lastRow(page)).toEqual(['13', '', '14', '15']);
});

// ADR-0003: the moved tile keeps focus, and Tab still follows the order on screen.
test('Enter moves the focused tile, which keeps focus', async ({ page }) => {
  await tile(page, 14).focus();
  await page.keyboard.press('Enter');
  expect(await lastRow(page)).toEqual(['13', '', '14', '15']);
  await expect(tile(page, 14)).toBeFocused();
  await expect(tile(page, 14)).toHaveAccessibleName('14, row 4, column 3');
  await page.keyboard.press('Tab');
  await expect(tile(page, 15)).toBeFocused();
});

test('a swipe slides a tile', async ({ page }) => {
  const box = await tile(page, 14).boundingBox();
  if (box === null) throw new Error('tile 14 is not visible');
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, y, { steps: 5 });
  await page.mouse.up();
  expect(await lastRow(page)).toEqual(['13', '', '14', '15']);
  await expect(moves(page)).toHaveText('1');
});

test('dismissing the size menu without changing it keeps the board', async ({ page }) => {
  await page.getByLabel('Board size').click();
  await page.keyboard.press('Escape');
  expect(await lastRow(page)).toEqual(['13', '14', '', '15']);
  await expect(page.getByRole('group', { name: 'Board, 4 by 4' })).toBeVisible();
});

/** Presses a key and counts the animations running right after it, in one task. */
/** Animations on the board right after a key; buttons that change state may fade on their own. */
const animationsAfter = (page: Page, key: string): Promise<number> =>
  page.evaluate((name) => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
    return document.getAnimations().filter((animation) => {
      const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
      return (target?.closest('.board') ?? null) !== null;
    }).length;
  }, key);

// Old issue 6: the 2022 tiles did not move, only their text changed.
test('a move animates the tile', async ({ page }) => {
  expect(await animationsAfter(page, 'ArrowRight')).toBe(1);
});

test('a move does not animate when reduced motion is asked for', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(NEAR_SOLVED);
  expect(await animationsAfter(page, 'ArrowRight')).toBe(0);
  expect(await lastRow(page)).toEqual(['13', '', '14', '15']);
});

test('a broken puzzle link starts a new game and says so', async ({ page }) => {
  await page.goto('./?p=4x4.nope');
  await expect(page.getByRole('status')).toHaveText(
    'This puzzle link is broken, so a new game has started.',
  );
  await expect(page.locator('.board .tile')).toHaveCount(15);
});
