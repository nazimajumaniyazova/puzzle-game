import { defineConfig, devices } from '@playwright/test';

const isCI = Boolean(process.env['CI']);
const port = 4173;

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${String(port)}/puzzle-game/`,
    trace: 'on-first-retry',
    // A service worker answers requests before page.route() sees them, which the tests of pictures
    // and links rely on. e2e/offline.spec.ts turns it back on.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'chrome', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  // Test the production build, served under the same base path as GitHub Pages.
  webServer: {
    command: `pnpm build && pnpm preview --port ${String(port)} --strictPort`,
    url: `http://localhost:${String(port)}/puzzle-game/`,
    reuseExistingServer: !isCI,
    // tsc prints compile errors to stdout, which Playwright drops by default; without this a
    // broken build only shows "webServer was not able to start".
    stdout: 'pipe',
  },
});
