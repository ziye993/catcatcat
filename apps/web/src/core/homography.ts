export type QuadPoint = { x: number; y: number };

function solve(matrix: number[][], rhs: number[]): number[] | null {
  const n = rhs.length;
  const rows = matrix.map((row, i) => [...row, rhs[i]]);
  for (let i = 0; i < n; i += 1) {
    let pivot = i;
    for (let r = i + 1; r < n; r += 1) {
      if (Math.abs(rows[r][i]) > Math.abs(rows[pivot][i])) pivot = r;
    }
    [rows[i], rows[pivot]] = [rows[pivot], rows[i]];
    if (Math.abs(rows[i][i]) < 1e-10) return null;
    const scale = rows[i][i];
    for (let c = i; c <= n; c += 1) rows[i][c] /= scale;
    for (let r = 0; r < n; r += 1) {
      if (r === i) continue;
      const factor = rows[r][i];
      for (let c = i; c <= n; c += 1) rows[r][c] -= factor * rows[i][c];
    }
  }
  return rows.map((row) => row[n]);
}

/** CSS matrix3d that maps a source quad onto a destination quad. */
export function quadMatrix3d(src: [QuadPoint, QuadPoint, QuadPoint, QuadPoint], dst: [QuadPoint, QuadPoint, QuadPoint, QuadPoint]) {
  const a: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    const s = src[i];
    const d = dst[i];
    a.push([s.x, s.y, 1, 0, 0, 0, -s.x * d.x, -s.y * d.x]);
    b.push(d.x);
    a.push([0, 0, 0, s.x, s.y, 1, -s.x * d.y, -s.y * d.y]);
    b.push(d.y);
  }
  const h = solve(a, b);
  if (!h) return null;
  const [h00, h01, h02, h10, h11, h12, h20, h21] = h;
  return `matrix3d(${h00},${h10},0,${h20},${h01},${h11},0,${h21},0,0,1,0,${h02},${h12},0,1)`;
}
