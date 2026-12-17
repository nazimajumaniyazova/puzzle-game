import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

// 3×3, one move from solved: ArrowLeft slides tile 8 into the blank.
const NEAR_SOLVED = '3x3.BCDEFGHAI';
const SAVE_KEY = 'puzzle-game:save:v1';
const RECORDS_KEY = 'puzzle-game:records:v2';
/** Where v2.1.0 kept records; the game reads them until it saves under the new key. */
const LEGACY_RECORDS_KEY = 'puzzle-game:records:v1';

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Solved!' });
const result = (page: Page, n: number) => dialog(page).getByRole('definition').nth(n);

/** Notes when the dialog opens and how many board animations still run then; confetti may. */
const watchDialog = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.querySelector('dialog[open]') === null) return;
      const running = document.getAnimations().filter((a) => {
        const target = a.effect instanceof KeyframeEffect ? a.effect.target : null;
        return a.playState === 'running' && (target?.closest('.board') ?? null) !== null;
      });
      document.body.dataset['runningAtOpen'] = String(running.length);
      document.body.dataset['openedAt'] = String(performance.now());
    }).observe(document, { attributes: true, attributeFilter: ['open'], subtree: true });
  });
};

/** Presses a key at once, in the page, and returns when it was pressed. */
const press = (page: Page, key: string): Promise<number> =>
  page.evaluate((name) => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
    return performance.now();
  }, key);

// Old issue 4: the 2022 game opened its win message seconds after the last move.
test('opens when the last tile lands, not before and not later', async ({ page }) => {
  await watchDialog(page);
  await page.goto(`./?p=${NEAR_SOLVED}`);
  // Right after loading, Chrome starts animations only with its first frames; wait for them.
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }),
  );
  const pressedAt = await press(page, 'ArrowLeft');
  await expect(dialog(page)).toBeVisible();
  const openedAt = Number(await page.locator('body').getAttribute('data-opened-at'));
  // The move lasts 120 ms; the 2022 delay was seconds.
  expect(openedAt - pressedAt).toBeLessThan(500);
  await expect(page.locator('body')).toHaveAttribute('data-running-at-open', '0');
});

test('shows the result, and focus goes back to the board on close', async ({ page }) => {
  await page.goto(`./?p=${NEAR_SOLVED}`);
  await page.keyboard.press('ArrowLeft');
  await expect(result(page, 0)).toHaveText('0:00');
  await expect(result(page, 1)).toHaveText('1');
  await expect(dialog(page)).toContainText('Games from a puzzle link, or with hints');
  await expect(page.getByRole('button', { name: 'Play again' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(page.locator('.board .tile').first()).toBeFocused();
});

// Found with a screen reader (#142): focus lands on Play again, so only the dialog's name and
// description are read, and without a description the result was skipped.
test('a screen reader hears the result as the dialog opens', async ({ page }) => {
  await page.goto(`./?p=${NEAR_SOLVED}`);
  await page.keyboard.press('ArrowLeft');
  await expect(dialog(page)).toHaveAccessibleDescription(
    'Time 0:00. Moves 1. Optimum 1. ' +
      'Games from a puzzle link, or with hints or Solve for me, do not set records.',
  );
});

test('a screen reader hears an optimum that arrives after the dialog opened', async ({ page }) => {
  // The solver's worker loads late, so the optimum comes in while the dialog is already open.
  await page.route('**/assets/worker-*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.goto(`./?p=${NEAR_SOLVED}`);
  await page.keyboard.press('ArrowLeft');
  const live = dialog(page).locator('[aria-live="polite"]');
  await expect(dialog(page)).toBeVisible();
  await expect(live).toBeEmpty();
  await expect(live).toHaveText('Optimum 1.');
});

test('Play again starts a new game of the same size', async ({ page }) => {
  await page.goto(`./?p=${NEAR_SOLVED}`);
  await page.keyboard.press('ArrowLeft');
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByRole('group', { name: 'Board, 3 by 3' })).toBeVisible();
  await expect(page.getByRole('definition').nth(1)).toHaveText('0');
});

test('compares a win with the best of v2.1.0 and keeps the better result', async ({ page }) => {
  await page.addInitScript(
    ({ saveKey, recordsKey, board }) => {
      const save = {
        version: 1,
        mode: 'classic',
        status: 'ready',
        start: board,
        board,
        past: [],
        future: [],
        moves: 0,
        accumulatedMs: 5000,
        hints: 0,
        assisted: false,
      };
      localStorage.setItem(saveKey, JSON.stringify(save));
      const records = { version: 1, bests: { '3x3': { timeMs: 3000, moves: 4 } } };
      localStorage.setItem(recordsKey, JSON.stringify(records));
    },
    { saveKey: SAVE_KEY, recordsKey: LEGACY_RECORDS_KEY, board: NEAR_SOLVED },
  );
  await page.goto('./');
  await page.keyboard.press('ArrowLeft');
  await expect(result(page, 0)).toHaveText('0:05, best 0:03');
  await expect(result(page, 1)).toHaveText('1, new best');
  const stored = await page.evaluate((key) => localStorage.getItem(key), RECORDS_KEY);
  expect(JSON.parse(stored ?? 'null')).toEqual({
    version: 2,
    records: { classic: { '3x3': { timeMs: 3000, moves: 1, solved: 2 } } },
  });
});

test('starts the records over when they are corrupted, and says so', async ({ page }) => {
  await page.addInitScript((key) => {
    localStorage.setItem(key, '{"version":');
  }, RECORDS_KEY);
  await page.goto('./');
  await expect(page.getByRole('status')).toHaveText(
    'Your best results could not be read, so they start over.',
  );
});

test('compares the game with the optimum and plays the optimum back', async ({ page }) => {
  await page.goto(`./?p=${NEAR_SOLVED}`);
  await page.keyboard.press('ArrowLeft');
  await expect(dialog(page).getByRole('term').nth(2)).toHaveText('Optimum');
  await expect(result(page, 2)).toHaveText('1');
  await page.getByRole('button', { name: 'Show optimal solution' }).click();
  await expect(dialog(page)).toBeHidden();
  const live = page.locator('#app > .visually-hidden[aria-live="polite"]');
  await expect(live).toHaveText('Optimal solution, 1 move.');
  // The replay starts from the starting board, where 8 is still in the corner.
  await expect(page.getByRole('button', { name: '8, row 3, column 3' })).toBeVisible();
  await expect(live).toHaveText('End of the optimal solution.');
  await expect(page.getByRole('button', { name: '8, row 3, column 2' })).toBeVisible();
});

test('a 4×4 game gets its optimum before the pattern tables are built', async ({ page }) => {
  await page.goto('./?p=4x4.BCDEFGHIJKLMNOAP');
  await page.keyboard.press('ArrowLeft');
  await expect(result(page, 2)).toHaveText('1');
});
