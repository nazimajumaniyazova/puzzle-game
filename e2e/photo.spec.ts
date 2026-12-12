import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

// 4×4, one move from solved: the last row is 13, 14, blank, 15.
const NEAR_SOLVED = './?p=4x4.BCDEFGHIJKLMNOAP';

/**
 * A 2400 × 1600 PNG drawn in the page: green outside the middle square, whose left half is red and
 * right half blue. A crop that is square, centered and scaled down shows only red and blue.
 */
const testPhoto = async (page: Page): Promise<Buffer> => {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 2400;
    canvas.height = 1600;
    const context = canvas.getContext('2d');
    if (context === null) return '';
    context.fillStyle = 'lime';
    context.fillRect(0, 0, 2400, 1600);
    context.fillStyle = 'red';
    context.fillRect(400, 0, 800, 1600);
    context.fillStyle = 'blue';
    context.fillRect(1200, 0, 800, 1600);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(dataUrl.split(',')[1] ?? '', 'base64');
};

/** The size of the picture on the tiles and the colors of its top corners, as [r, g, b]. */
const shownPhoto = (page: Page) =>
  page.locator('.board [data-tile="1"]').evaluate(async (tile) => {
    const url = /url\("(.+)"\)/.exec(getComputedStyle(tile).backgroundImage)?.[1] ?? '';
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    context?.drawImage(image, 0, 0);
    const pixel = (x: number): number[] =>
      Array.from(context?.getImageData(x, 8, 1, 1).data ?? []).slice(0, 3);
    return {
      url,
      width: image.naturalWidth,
      height: image.naturalHeight,
      left: pixel(8),
      right: pixel(image.naturalWidth - 8),
    };
  });

const openPictures = (page: Page) => page.getByRole('button', { name: 'Picture' }).click();
const status = (page: Page) => page.getByRole('dialog').getByRole('status');

test('a photo is cropped square, kept across a reload and forgotten', async ({ page }) => {
  await page.goto(NEAR_SOLVED);
  await openPictures(page);
  await expect(
    page.getByText('Your photo stays on this device and is never uploaded.'),
  ).toBeVisible();
  await expect(page.getByRole('radio', { name: 'My photo' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Forget my photo' })).toBeHidden();

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose a photo' }).click();
  await (
    await chooser
  ).setFiles({
    name: 'photo.png',
    mimeType: 'image/png',
    buffer: await testPhoto(page),
  });
  await expect(status(page)).toHaveText('Your photo is on the tiles.');
  await expect(page.getByRole('radio', { name: 'My photo' })).toBeChecked();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('.board')).toHaveClass(/has-picture/);

  const photo = await shownPhoto(page);
  expect(photo.url).toMatch(/^blob:/);
  expect([photo.width, photo.height]).toEqual([1024, 1024]);
  // Red at the top left and blue at the top right: no green, so nothing outside the middle.
  expect(photo.left[0]).toBeGreaterThan(200);
  expect(photo.left[1]).toBeLessThan(60);
  expect(photo.right[2]).toBeGreaterThan(200);
  expect(photo.right[1]).toBeLessThan(60);

  await page.reload();
  await expect(page.locator('.board')).toHaveClass(/has-picture/);
  expect((await shownPhoto(page)).width).toBe(1024);
  await openPictures(page);
  await expect(page.getByRole('radio', { name: 'My photo' })).toBeChecked();
  await page.getByRole('button', { name: 'Forget my photo' }).click();
  await expect(status(page)).toHaveText('Your photo is forgotten.');
  await expect(page.getByRole('radio', { name: 'My photo' })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'Numbers only' })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Choose a photo' })).toBeFocused();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('.board')).not.toHaveClass(/has-picture/);

  await page.reload();
  await expect(page.locator('.board')).not.toHaveClass(/has-picture/);
  // No notice about a missing photo: forgetting it also took it off the tiles' settings.
  await expect(page.locator('.header').getByRole('status')).not.toContainText('photo');
});

test('a file that is not a picture changes nothing and says why', async ({ page }) => {
  await page.goto(NEAR_SOLVED);
  await openPictures(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose a photo' }).click();
  await (
    await chooser
  ).setFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('not a picture'),
  });
  await expect(status(page)).toHaveText('This file could not be read as a picture.');
  await expect(page.getByRole('radio', { name: 'Numbers only' })).toBeChecked();
  await expect(page.locator('.board')).not.toHaveClass(/has-picture/);
});

test('a photo gone from the browser leaves the numbers and says so', async ({ page }) => {
  // The settings say the tiles show the photo, but IndexedDB is empty, as after clearing it.
  await page.addInitScript(() => {
    localStorage.setItem('puzzle-game:settings:v1', '{"version":1,"picture":"photo"}');
  });
  await page.goto(NEAR_SOLVED);
  await expect(page.locator('.header').getByRole('status')).toHaveText(
    'Your photo is no longer in this browser, so the tiles show numbers.',
  );
  await expect(page.locator('.board')).not.toHaveClass(/has-picture/);
});
