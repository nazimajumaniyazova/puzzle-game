import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

// The policy from the plan. GitHub Pages cannot send headers, so it comes in a <meta> tag that only
// the production build adds; the dev server's hot reload needs inline scripts and a WebSocket.
const CSP =
  "default-src 'self'; img-src 'self' blob: data:; worker-src 'self'; object-src 'none'; base-uri 'self'";

const NEAR_SOLVED = './?p=4x4.BCDEFGHIJKLMNOAP';

/** Collects CSP violations in `data-csp-violations` on <html>, so a test can show what was blocked. */
const recordViolations = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      const root = document.documentElement;
      const seen = root.dataset['cspViolations'] ?? '';
      root.dataset['cspViolations'] = `${seen}${event.violatedDirective} ${event.blockedURI}\n`;
    });
  });
};

test('names the game and describes it', async ({ page }) => {
  await page.goto('./');
  await expect(page).toHaveTitle('Sliding Puzzle');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sliding Puzzle');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /sliding puzzle/i,
  );
  await expect(page.locator('meta[name="author"]')).toHaveAttribute(
    'content',
    'Nazima Jumaniyazova',
  );
});

test('has an icon that loads', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel="icon"]').getAttribute('href');
  expect(href).not.toBeNull();
  const response = await request.get(new URL(href ?? '', page.url()).href);
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toContain('image/svg+xml');
});

// The browser's toolbar takes theme-color; it must match the page background in both themes.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`theme-color matches the ${colorScheme} background`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('./');
    const { meta, background } = await page.evaluate(() => {
      const active = Array.from(
        document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'),
      ).find((tag) => matchMedia(tag.media).matches);
      // A 1-pixel probe turns the hex in the tag into the rgb() form getComputedStyle returns.
      const probe = document.createElement('i');
      probe.style.color = active?.content ?? '';
      document.body.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return { meta: color, background: getComputedStyle(document.body).backgroundColor };
    });
    expect(meta).toBe(background);
  });
}

test('the production build sets the content security policy', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute(
    'content',
    CSP,
  );
});

test('a whole game breaks no rule of the policy', async ({ page }) => {
  await recordViolations(page);
  await page.goto(NEAR_SOLVED);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Theme').selectOption('dark');
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('dialog', { name: 'Solved!' })).toBeVisible();
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-csp-violations');
});

test('the solver worker starts with the first move of a 4×4 game, not with the page', async ({
  page,
}) => {
  const workers: string[] = [];
  page.on('worker', (worker) => workers.push(worker.url()));
  await page.goto(NEAR_SOLVED);
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  expect(workers).toEqual([]);
  const started = page.waitForEvent('worker');
  await page.keyboard.press('ArrowRight');
  expect((await started).url()).toMatch(/\/assets\/worker-[\w-]+\.js$/);
});

test('the manifest names the game and icons that load', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifestUrl = new URL(String(href), page.url());
  // `as`: the manifest is our own file, and the expectations below check the fields it names.
  const manifest = (await (await request.get(manifestUrl.href)).json()) as {
    name: string;
    icons: { src: string }[];
  };
  expect(manifest.name).toBe(await page.title());
  expect(manifest.icons.length).toBeGreaterThan(0);
  for (const icon of [...manifest.icons, { src: 'apple-touch-icon.png' }]) {
    const response = await request.get(new URL(icon.src, manifestUrl).href);
    expect(response.headers()['content-type'], icon.src).toBe('image/png');
  }
});
