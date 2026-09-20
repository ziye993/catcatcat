type Point = { x: number; y: number };

// A single low-frequency height field: successive thresholds form nested,
// continuous colour bands rather than independently scattered paint spots.
const STEP = 28;
const WIDTH = 112;
const HEIGHT = 72;
const PAD = 280;

function elevation(x: number, y: number) {
  const u = x + 85 * Math.sin(y / 260);
  const v = y + 70 * Math.sin(x / 340);
  return .5 + .17 * Math.sin(u / 200 + v / 300)
    + .15 * Math.cos(v / 160 - u / 320)
    + .08 * Math.sin(u / 390 - v / 135)
    + .028 * Math.sin(u / 63 + v / 87);
}

function contour(threshold: number) {
  const values = Array.from({ length: HEIGHT + 1 }, (_, y) =>
    Array.from({ length: WIDTH + 1 }, (_, x) =>
      x === 0 || y === 0 || x === WIDTH || y === HEIGHT ? -1 : elevation(x * STEP - PAD, y * STEP - PAD)));
  const vertices = new Map<string, Point>();
  const neighbours = new Map<string, string[]>();
  const connect = (a: string, b: string) => {
    neighbours.set(a, [...(neighbours.get(a) ?? []), b]);
    neighbours.set(b, [...(neighbours.get(b) ?? []), a]);
  };
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
    const corners = [[x,y], [x+1,y], [x+1,y+1], [x,y+1]];
    const levels = corners.map(([cx,cy]) => values[cy][cx]);
    const mask = levels.reduce((sum, v, i) => sum | (v > threshold ? 1 << i : 0), 0);
    if (mask === 0 || mask === 15) continue;
    const keys = [`h:${x}:${y}`, `v:${x+1}:${y}`, `h:${x}:${y+1}`, `v:${x}:${y}`];
    const edge = (index: number) => {
      const key = keys[index];
      if (!vertices.has(key)) {
        const next = (index + 1) % 4;
        const t = (threshold - levels[index]) / (levels[next] - levels[index]);
        vertices.set(key, {
          x: (corners[index][0] + (corners[next][0] - corners[index][0]) * t) * STEP - PAD,
          y: (corners[index][1] + (corners[next][1] - corners[index][1]) * t) * STEP - PAD,
        });
      }
      return key;
    };
    const pairs: Record<number, number[][]> = {
      1:[[3,0]], 2:[[0,1]], 3:[[3,1]], 4:[[1,2]], 6:[[0,2]], 7:[[3,2]],
      8:[[2,3]], 9:[[2,0]], 11:[[2,1]], 12:[[1,3]], 13:[[1,0]], 14:[[0,3]],
    };
    const highCentre = levels.reduce((sum,v)=>sum+v,0)/4 > threshold;
    const segments = mask === 5 ? (highCentre ? [[0,1],[2,3]] : [[3,0],[1,2]])
      : mask === 10 ? (highCentre ? [[3,0],[1,2]] : [[0,1],[2,3]]) : pairs[mask];
    for (const [a,b] of segments) connect(edge(a), edge(b));
  }
  const visited = new Set<string>();
  const paths: string[] = [];
  for (const start of neighbours.keys()) {
    if (visited.has(start)) continue;
    const ring: Point[] = [];
    let current = start;
    while (!visited.has(current)) {
      visited.add(current);
      ring.push(vertices.get(current)!);
      const next = neighbours.get(current)!.find(key => !visited.has(key));
      if (!next) break;
      current = next;
    }
    if (ring.length < 3) continue;
    const midpoint = (a: Point,b: Point) => `${((a.x+b.x)/2).toFixed(1)} ${((a.y+b.y)/2).toFixed(1)}`;
    paths.push(`M ${midpoint(ring[ring.length-1],ring[0])} ` + ring.map((p,i)=>
      `Q ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${midpoint(p,ring[(i+1)%ring.length])}`).join(' ') + ' Z');
  }
  return paths.join(' ');
}

// Cached once and reused by every island, material, editor view and 3D texture.
export const TERRAIN_CONTOURS = [.43, .56, .69].map(contour);
