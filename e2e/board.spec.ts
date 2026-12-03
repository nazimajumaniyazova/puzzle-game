import { expect, test } from '@playwright/test';

// The new game lives on next.html until #27 moves it to the main page.
test.beforeEach(async ({ page }) => {
  await page.goto('./next.html');
});

test('shows a 4×4 board of 15 tile buttons', async ({ page }) => {
  const board = page.getByRole('group', { name: 'Board, 4 by 4' });
  await expect(board.getByRole('button')).toHaveCount(15);
});

// ADR-0003: Tab and screen readers follow DOM order, so it must be the order on screen.
test('puts the tiles in the DOM in the order they appear on screen', async ({ page }) => {
  const cells = page.locator('.board > *');
  await expect(cells).toHaveCount(16);
  const boxes = await cells.evaluateAll((nodes) =>
    nodes.map((node) => {
      const { left, top } = node.getBoundingClientRect();
      return { left: Math.round(left), top: Math.round(top) };
    }),
  );
  const onScreen = [...boxes].sort((a, b) => a.top - b.top || a.left - b.left);
  expect(boxes).toEqual(onScreen);
});

test('names each tile by its number and place', async ({ page }) => {
  const cells = await page
    .locator('.board > *')
    .evaluateAll((nodes) =>
      nodes.map((node) => ({ text: node.textContent, label: node.getAttribute('aria-label') })),
    );
  cells.forEach(({ text, label }, index) => {
    if (text === '') return;
    const row = Math.floor(index / 4) + 1;
    const column = (index % 4) + 1;
    expect(label).toBe(`${text}, row ${String(row)}, column ${String(column)}`);
  });
});

// A click moves the whole row or column up to the blank, so the 3 tiles in the blank's row and the
// 3 in its column can move; every other tile is marked as one that cannot.
test('marks the tiles that cannot move', async ({ page }) => {
  await expect(page.locator('.board .tile[aria-disabled="false"]')).toHaveCount(6);
  await expect(page.locator('.board .tile[aria-disabled="true"]')).toHaveCount(9);
});
