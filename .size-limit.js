/**
 * Bundle budget: a measurement plus 10%, after Brotli compression, so a heavy dependency or an
 * accidental import shows up in review instead of on players' phones. App JavaScript: 13.87 kB
 * with offline play (#125; 12.6 kB with the built-in pictures in #109); CSS 1.45 kB with the
 * pictures (#109); the solver worker 2.74 kB (#86); the service worker 637 B (#125). The pictures themselves are files in public/
 * that load only when chosen, so no budget counts them. The worker is its own entry: it loads only
 * once a game is played. Raise a limit only in a PR that says why.
 */
export default [
  { name: 'App JavaScript', path: 'dist/assets/index-*.js', limit: '15.26 kB' },
  { name: 'Solver worker', path: 'dist/assets/worker-*.js', limit: '3.02 kB' },
  { name: 'App CSS', path: 'dist/assets/*.css', limit: '1.6 kB' },
  { name: 'Service worker', path: 'dist/sw.js', limit: '0.7 kB' },
];
