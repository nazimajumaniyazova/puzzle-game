import { expect, test } from '@playwright/test';

// A game portal shows the game in a 16:9 frame (907×510 and 821×462 on desktop, 1077×606 on a wider
// page), and phones are held upright: the whole game must fit without scrolling (#155).
const SIZES = [
  { width: 907, height: 510, columns: 2 },
  { width: 821, height: 462, columns: 2 },
  { width: 1077, height: 606, columns: 2 },
  { width: 450, height: 800, columns: 1 },
  { width: 390, height: 844, columns: 1 },
] as const;

for (const { width, height, columns } of SIZES) {
  test(`the whole game fits ${String(width)}×${String(height)} without scrolling`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    await expect(page.locator('.board .tile')).toHaveCount(15);
    await page.evaluate(() => document.fonts.ready);

    // WebKit on Windows has no Web Audio and says so; Safari itself has sound. Notices are rare and
    // may reach below the fold, so the one that only this test browser shows is cleared first.
    await page.locator('.notice').evaluate((notice) => {
      if (notice.textContent.startsWith('Sound is not available')) notice.textContent = '';
    });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollHeight - window.innerHeight,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const board = page.locator('.board');
    const solve = page.getByRole('button', { name: 'Solve for me' });
    await expect(board).toBeInViewport({ ratio: 1 });
    await expect(solve).toBeInViewport({ ratio: 1 });

    // A wide, short frame keeps the card beside the board instead of the phone's single column.
    const [boardBox, solveBox] = await Promise.all([board.boundingBox(), solve.boundingBox()]);
    const beside =
      boardBox !== null && solveBox !== null && solveBox.x >= boardBox.x + boardBox.width;
    expect(beside).toBe(columns === 2);
  });
}
