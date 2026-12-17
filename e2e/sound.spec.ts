import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

// 4×4, one move from solved: the blank is third in the last row.
const NEAR_SOLVED = './?p=4x4.BCDEFGHIJKLMNOAP';

const soundButton = (page: Page) => page.getByRole('button', { name: 'Sound' });
const tile = (page: Page, n: number) => page.locator(`.board .tile[data-tile="${String(n)}"]`);
const clicks = (page: Page) => page.locator('html');

/** Counts the tones the page makes in `data-tones` on <html>; each click starts one oscillator. */
const countTones = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    if (typeof BaseAudioContext === 'undefined') return;
    // eslint-disable-next-line @typescript-eslint/unbound-method -- Reflect.apply below passes this.
    const original = BaseAudioContext.prototype.createOscillator;
    BaseAudioContext.prototype.createOscillator = new Proxy(original, {
      apply(target, context, args) {
        const root = document.documentElement;
        root.dataset['tones'] = String(Number(root.dataset['tones'] ?? '0') + 1);
        // Reflect.apply calls the original with the audio context it was called on; it is typed as
        // returning any, and createOscillator returns an OscillatorNode.
        return Reflect.apply(target, context, args) as OscillatorNode;
      },
    });
  });
};

test.beforeEach(async ({ page }) => {
  await countTones(page);
});

/** Skips a test that needs sound where the browser build has no Web Audio (Playwright's WebKit on Windows). */
const needWebAudio = async (page: Page): Promise<void> => {
  const missing = await page.evaluate(() => typeof AudioContext === 'undefined');
  test.skip(missing, 'This browser build has no Web Audio');
};

// Old issue 9: the 2022 game clicked on tiles that could not move and on the blank.
test('a move clicks; a tile that cannot move and the blank do not', async ({ page }) => {
  await page.goto(NEAR_SOLVED);
  await needWebAudio(page);
  await expect(soundButton(page)).toHaveAttribute('aria-pressed', 'true');
  // Playwright waits for aria-disabled elements to become enabled; force clicks them as a person can.
  await tile(page, 1).click({ force: true });
  await page.locator('.board .blank').click({ force: true });
  await expect(clicks(page)).not.toHaveAttribute('data-tones');
  await page.keyboard.press('ArrowRight');
  await expect(clicks(page)).toHaveAttribute('data-tones', '1');
});

test('the toggle turns sound off and the choice survives a reload', async ({ page }) => {
  await page.goto(NEAR_SOLVED);
  await needWebAudio(page);
  await soundButton(page).click();
  await expect(soundButton(page)).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('definition').nth(1)).toHaveText('1');
  await expect(clicks(page)).not.toHaveAttribute('data-tones');
  await page.reload();
  await expect(soundButton(page)).toHaveAttribute('aria-pressed', 'false');
});

test('without Web Audio the toggle is off and the page says why', async ({ page }) => {
  await page.addInitScript(() => {
    // Simulates a browser without Web Audio; the property is configurable on window.
    Reflect.deleteProperty(window, 'AudioContext');
  });
  await page.goto('./');
  await expect(soundButton(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(soundButton(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('status')).toHaveText('Sound is not available in this browser.');
});

test('previewing wood keeps the game muted and saves the sound', async ({ page }) => {
  await page.goto(NEAR_SOLVED);
  await needWebAudio(page);
  await soundButton(page).click();
  const settings = page.getByRole('button', { name: 'Settings' });
  await settings.click();
  const choice = page.getByLabel('Move sound');
  await expect(choice).toHaveValue('By tile color');
  await choice.selectOption('Wood');
  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(clicks(page)).toHaveAttribute('data-tones', '3');
  await page.keyboard.press('Escape');
  await expect(soundButton(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('definition').nth(1)).toHaveText('0');
  await page.reload();
  await settings.click();
  await expect(choice).toHaveValue('Wood');
  await page.keyboard.press('Escape');
  await soundButton(page).click();
  await page.locator('.board .tile[aria-disabled="false"]').first().click();
  await expect(clicks(page)).toHaveAttribute('data-tones', '3');
});

test('a saved tile slide plays on moves and undo', async ({ page }) => {
  await page.addInitScript(() => {
    if (typeof AudioBufferSourceNode === 'undefined') return;
    // eslint-disable-next-line @typescript-eslint/unbound-method -- Reflect.apply passes the source.
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = new Proxy(start, {
      apply(target, source, args) {
        const root = document.documentElement;
        root.dataset['contacts'] = String(Number(root.dataset['contacts'] ?? '0') + 1);
        Reflect.apply(target, source, args);
      },
    });
  });
  await page.goto(NEAR_SOLVED);
  await needWebAudio(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Move sound').selectOption('Tile slide');
  await page.reload();
  await page.keyboard.press('ArrowRight');
  await expect(clicks(page)).toHaveAttribute('data-contacts', '1');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(clicks(page)).toHaveAttribute('data-contacts', '2');
});

test('the palette changes the automatic sound and leaves a fixed sound alone', async ({ page }) => {
  await page.addInitScript(() => {
    const classic = { '4x4': { moves: 21, timeMs: 20000, solved: 5 } };
    localStorage.setItem(
      'puzzle-game:records:v2',
      JSON.stringify({ version: 2, records: { classic } }),
    );
  });
  await page.goto(NEAR_SOLVED);
  await needWebAudio(page);
  const settings = page.getByRole('button', { name: 'Settings' });
  await settings.click();
  const color = page.getByRole('combobox', { name: 'Tile color', exact: true });
  const choice = page.getByLabel('Move sound');
  const preview = page.getByRole('button', { name: /Preview/ });
  await expect(preview).toContainText('Soft pop');
  await color.selectOption('Ocean');
  await expect(preview).toContainText('Water drop');
  await color.selectOption('Rose');
  await expect(preview).toContainText('Marimba');
  await preview.click();
  await expect(clicks(page)).toHaveAttribute('data-tones', '3');
  await page.reload();
  await page.locator('.board .tile[aria-disabled="false"]').first().click();
  await expect(clicks(page)).toHaveAttribute('data-tones', '3');
  await settings.click();
  await choice.selectOption('Glass');
  await color.selectOption('Violet');
  await expect(preview).toContainText('Glass');
});
