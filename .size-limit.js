/**
 * Bundle budget: the first measurement plus 10% (7.48 kB and 950 B after Brotli compression,
 * December 2026), so a heavy dependency or an accidental import shows up in review instead of on
 * players' phones. Stage 4 adds the solver worker as its own entry. Raise a limit only in a PR that
 * says why.
 */
export default [
  { name: 'App JavaScript', path: 'dist/assets/*.js', limit: '8.23 kB' },
  { name: 'App CSS', path: 'dist/assets/*.css', limit: '1.05 kB' },
];
