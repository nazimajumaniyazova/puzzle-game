import type { Plugin } from 'vite';
import { defineConfig } from 'vite';

// GitHub Pages cannot send response headers, so the policy travels in a <meta> tag. Only the
// production build gets it: the dev server's hot reload injects inline scripts and opens a
// WebSocket, which the policy would block.
const CSP =
  "default-src 'self'; img-src 'self' blob: data:; worker-src 'self'; object-src 'none'; base-uri 'self'";

const contentSecurityPolicy = (): Plugin => ({
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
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
});
