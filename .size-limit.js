/**
 * Bundle budget: a measurement plus 10%, after Brotli compression, so a heavy dependency or an
 * accidental import shows up in review instead of on players' phones. App JavaScript: 9.85 kB with
 * the share button and the records dialog (#105, #107; 8.3 kB once hints arrived in #87); CSS
 * 1.08 kB with the records table (#107); the solver worker 2.74 kB (#86). The worker is its own
 * entry: it loads only once a game is played. Raise a limit only in a PR that says why.
 */
export default [
  { name: 'App JavaScript', path: 'dist/assets/index-*.js', limit: '10.84 kB' },
  { name: 'Solver worker', path: 'dist/assets/worker-*.js', limit: '3.02 kB' },
  { name: 'App CSS', path: 'dist/assets/*.css', limit: '1.19 kB' },
];
