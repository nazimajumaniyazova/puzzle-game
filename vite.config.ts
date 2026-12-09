import type { Plugin } from 'vite';
import { defineConfig } from 'vite';

// GitHub Pages cannot send response headers, so the policy travels in a <meta> tag. Only the
// production build gets it: the dev server's hot reload injects inline scripts and opens a
// WebSocket, which the policy would block.
const CSP =
  "default-src 'self'; img-src 'self' blob: data:; worker-src 'self'; object-src 'none'; base-uri 'self'";

// The 2022 page loads its font from Google Fonts, which the policy blocks. #27 deletes that page
// and this exception with it.
const WITHOUT_POLICY = new Set(['/index.html']);

const contentSecurityPolicy = (): Plugin => ({
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: (_html, { path }) =>
    WITHOUT_POLICY.has(path)
      ? []
      : [
          {
            tag: 'meta',
            attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
            // First in <head>, so the policy is in force before anything it covers loads.
            injectTo: 'head-prepend',
          },
        ],
});

export default defineConfig({
  // GitHub Pages serves the project under /puzzle-game/.
  base: '/puzzle-game/',
  plugins: [contentSecurityPolicy()],
  build: {
    rolldownOptions: {
      // next.html hosts the new game until #27 replaces the 2022 one in index.html.
      input: ['index.html', 'next.html'],
    },
  },
});
