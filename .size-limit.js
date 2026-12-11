/**
 * Bundle budget: the first measurement plus 10%, after Brotli compression (app JavaScript 7.48 kB
 * and CSS 950 B in December 2026; the solver worker 2.74 kB when it arrived with #86), so a heavy
 * dependency or an accidental import shows up in review instead of on players' phones. The worker
 * is its own entry: it loads only once a 4×4 game is played. Raise a limit only in a PR that says
 * why.
 */
export default [
  { name: 'App JavaScript', path: 'dist/assets/index-*.js', limit: '8.23 kB' },
  { name: 'Solver worker', path: 'dist/assets/worker-*.js', limit: '3.02 kB' },
  { name: 'App CSS', path: 'dist/assets/*.css', limit: '1.05 kB' },
];
