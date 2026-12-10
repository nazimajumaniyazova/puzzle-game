/**
 * The four neighbors of each cell, flattened: `cell * 4 + k`, and -1 past the edge. Both solvers
 * move the blank through this table instead of computing rows and columns on every step.
 */
export function neighborTable(rows: number, cols: number): Int8Array {
  const table = new Int8Array(rows * cols * 4).fill(-1);
  for (let cell = 0; cell < rows * cols; cell++) {
    const row = Math.floor(cell / cols);
    const col = cell % cols;
    if (row > 0) table[cell * 4] = cell - cols;
    if (row < rows - 1) table[cell * 4 + 1] = cell + cols;
    if (col > 0) table[cell * 4 + 2] = cell - 1;
    if (col < cols - 1) table[cell * 4 + 3] = cell + 1;
  }
  return table;
}
