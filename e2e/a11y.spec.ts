import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

// 4×4, one move from solved: the last row is 13, 14, blank, 15.
const NEAR_SOLVED = './?p=4x4.BCDEFGHIJKLMNOAP';

/** Fails with axe's own list of WCAG 2.2 A and AA violations, which names the rule and element. */
const expectNoViolations = async (page: Page): Promise<void> => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations).toEqual([]);
};

// The page's live region; the win dialog has its own for an optimum that comes in late.
const announcement = (page: Page) => page.locator('#app > .visually-hidden[aria-live="polite"]');

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the game screen has no axe violations in the ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('./');
    await expectNoViolations(page);
  });
}

test('the paused screen has no axe violations', async ({ page }) => {
  await page.goto(NEAR_SOLVED);
  await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'Pause' }).click();
  await expectNoViolations(page);
});

test('the win dialog has no axe violations', async ({ page }) => {
  await page.goto(NEAR_SOLVED);
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('dialog', { name: 'Solved!' })).toBeVisible();
  await expectNoViolations(page);
});

test('the picture chooser and a picture board have no axe violations', async ({ page }) => {
  await page.goto(NEAR_SOLVED);
  await page.getByRole('button', { name: 'Picture' }).click();
  await page.getByRole('radio', { name: /The Great Wave/ }).check();
  await expectNoViolations(page);
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Peek' }).click();
  await expectNoViolations(page);
});

test('a screen reader hears moves, undo, the win, pause and a new game', async ({ page }) => {
  await page.goto(NEAR_SOLVED);
  await page.keyboard.press('ArrowRight');
  await expect(announcement(page)).toHaveText('14 moved right. 1 move.');
  await page.keyboard.press('Control+z');
  await expect(announcement(page)).toHaveText('Undo: 14 moved left. 2 moves.');
  await page.keyboard.press('ArrowLeft');
  await expect(announcement(page)).toHaveText('15 moved left. 3 moves. Solved!');
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(announcement(page)).toHaveText('New 4 by 4 game.');
});

// Old issue 7: every 2022 control was a span, so a keyboard could not reach or see any of them.
test('Tab reaches every control and tile, and each shows a focus ring', async ({ page }) => {
  await page.goto('./');
  const reached: { name: string; outline: string }[] = [];
  for (let i = 0; i < 29; i += 1) {
    await page.keyboard.press('Tab');
    reached.push(
      await page.evaluate(() => {
        const element = document.activeElement;
        if (!(element instanceof HTMLElement)) return { name: '', outline: '' };
        const name = element.getAttribute('aria-label') ?? element.textContent;
        return { name: name.trim(), outline: getComputedStyle(element).outlineStyle };
      }),
    );
  }
  const names = reached.map(({ name }) => name);
  // The top bar, then the controls card; Peek is hidden while the tiles show numbers.
  expect(names.slice(0, 14)).toEqual([
    'Daily puzzle',
    'Picture gallery',
    'Lab',
    'Records',
    'Sound',
    'Settings',
    'Share puzzle',
    'Undo',
    'Redo',
    'Hint',
    'Pause',
    expect.stringContaining('3×3'),
    'New game',
    'Solve for me',
  ]);
  // Then the 15 tiles, named by number and place.
  expect(names.slice(14).every((name) => /^\d+, row \d, column \d$/.test(name))).toBe(true);
  expect(reached.every(({ outline }) => outline === 'solid')).toBe(true);
});

test.describe('at 320 px wide', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('nothing scrolls sideways and every control fits', async ({ page }) => {
    await page.goto(NEAR_SOLVED);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
    // Visible ones: Peek stays hidden until the tiles show a picture.
    const controls = page.locator('.header :is(button, select), .board button').filter({
      visible: true,
    });
    for (const control of await controls.all()) {
      const box = await control.boundingBox();
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
    }
  });

  test('the win dialog fits and has no axe violations', async ({ page }) => {
    await page.goto(NEAR_SOLVED);
    await page.keyboard.press('ArrowLeft');
    const dialog = page.getByRole('dialog', { name: 'Solved!' });
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect((box?.x ?? -1) >= 0 && (box?.x ?? 0) + (box?.width ?? 0) <= 320).toBe(true);
    await expectNoViolations(page);
  });
});
