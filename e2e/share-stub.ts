import type { Page } from '@playwright/test';

/** Captured by the stubs below, so the test sees what the page passed on. */
declare global {
  interface Window {
    shared?: ShareData;
    copied?: string;
  }
}

/**
 * Replaces the share sheet and the clipboard before the page loads. Real ones would open a system
 * dialog or need a permission, and they differ between the three browsers.
 */
export async function stub(page: Page, has: { share: boolean; copy: boolean }): Promise<void> {
  await page.addInitScript((has) => {
    // Deleted from the prototype, as in a browser without the Web Share API.
    Reflect.deleteProperty(Navigator.prototype, 'share');
    if (has.share) {
      Object.defineProperty(navigator, 'share', {
        value: (data: ShareData) => {
          window.shared = data;
          return Promise.resolve();
        },
      });
    }
    const writeText = (text: string) => {
      window.copied = text;
      return has.copy
        ? Promise.resolve()
        : Promise.reject(new DOMException('No', 'NotAllowedError'));
    };
    Object.defineProperty(navigator, 'clipboard', { value: { writeText } });
  }, has);
}
