// Records docs/demo.gif for the README from the production build, so the GIF can be made again
// the same way whenever the UI changes. Needs ffmpeg on PATH. Run with `pnpm demo`.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { chromium } from '@playwright/test';
import { preview } from 'vite';

// One optimal solution only (11 moves), so the hint is always the tile this script expects.
const BOARD = '4x4.FBCDGHLEJKPINOAM';
const SOLUTION = [15, 11, 7, 6, 5, 1, 2, 3, 4, 8, 12];
const SIZE = { width: 390, height: 844 };
const OUT = join(import.meta.dirname, '..', 'docs', 'demo.gif');

const server = await preview({ preview: { port: 4318, strictPort: true } });
const videos = mkdtempSync(join(tmpdir(), 'puzzle-demo-'));
const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    viewport: SIZE,
    colorScheme: 'light',
    recordVideo: { dir: videos, size: SIZE },
  });
  const page = await context.newPage();
  await page.goto(`http://localhost:4318/puzzle-game/?p=${BOARD}`);
  await page.waitForTimeout(1200);

  const move = async (tile: number, pause = 450): Promise<void> => {
    await page
      .locator('.board .tile')
      .filter({ hasText: new RegExp(`^${String(tile)}$`) })
      .click();
    await page.waitForTimeout(pause);
  };

  // A detour first, so the win dialog shows a gap to the optimum: 13 moves against 11.
  await move(14);
  await move(14, 700);
  for (const tile of SOLUTION.slice(0, 3)) await move(tile);
  await page.waitForTimeout(300);

  // The focus ring on the last moved tile would outshine the hint's outline.
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  await page.keyboard.press('h');
  const hinted = await page.locator('.tile.is-hinted').textContent();
  if (hinted !== String(SOLUTION[3])) throw new Error(`Unexpected hint: ${String(hinted)}`);
  await page.waitForTimeout(1800);

  for (const tile of SOLUTION.slice(3)) await move(tile, 380);
  await page
    .getByRole('dialog', { name: 'Solved!' })
    .getByText('Optimum', { exact: true })
    .waitFor();
  await page.waitForTimeout(3500);
  await context.close();

  const [video] = readdirSync(videos);
  if (video === undefined) throw new Error('Playwright saved no video');
  // Skip the blank page before the first paint; 64 colors without dithering keep it near 1.3 MB.
  execFileSync('ffmpeg', [
    ...['-v', 'error', '-y', '-ss', '0.3', '-i', join(videos, video)],
    '-vf',
    'fps=12,split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];' +
      '[b][p]paletteuse=dither=none:diff_mode=rectangle',
    ...['-loop', '0', OUT],
  ]);
} finally {
  await browser.close();
  await server.close();
  rmSync(videos, { recursive: true, force: true });
}
