/** Calls `visit` with every permutation of 0..n-1 (Heap's algorithm, one array reused). */
export function forEachPermutation(n: number, visit: (tiles: readonly number[]) => void): void {
  const tiles = Array.from({ length: n }, (_, i) => i);
  const counters = Array.from({ length: n }, () => 0);
  visit(tiles);
  let i = 1;
  while (i < n) {
    const counter = counters[i] ?? 0;
    if (counter < i) {
      const j = i % 2 === 0 ? 0 : counter;
      [tiles[i], tiles[j]] = [tiles[j] ?? 0, tiles[i] ?? 0];
      visit(tiles);
      counters[i] = counter + 1;
      i = 1;
    } else {
      counters[i] = 0;
      i++;
    }
  }
}
