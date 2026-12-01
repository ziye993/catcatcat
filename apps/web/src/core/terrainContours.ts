type Point = { x: number; y: number };

// A single low-frequency height field: successive thresholds form nested,
// continuous colour bands rather than independently scattered paint spots.
const STEP = 28;
// Fixed world-space size, NOT a fraction of island bounds. Extra cells close
// marching-squares paths outside the visible tile, never on its visible edges.
export const CONTOUR_TILE_SIZE = 3136;
const PAD = STEP * 2;
const WIDTH = CONTOUR_TILE_SIZE / STEP + 4;
const HEIGHT = WIDTH;

// Seeded periodic noise stays stable across saves and matches at tile seams.
// Unlike crossing sine waves, it does not arrange hilltops in regular rows.
function noise(x: number, y: number, cells: number, seed: number) {
  const u=x/CONTOUR_TILE_SIZE*cells,v=y/CONTOUR_TILE_SIZE*cells;
  const ix=Math.floor(u),iy=Math.floor(v);
  const fade=(t:number)=>t*t*t*(t*(t*6-15)+10);
  const hash=(cx:number,cy:number)=>{
    const wx=((cx%cells)+cells)%cells,wy=((cy%cells)+cells)%cells;
    let h=Math.imul(wx+seed,374761393)^Math.imul(wy+seed,668265263);
    h=Math.imul(h^(h>>>13),1274126177);
    return ((h^(h>>>16))>>>0)/4294967295*2-1;
  };
  const tx=fade(u-ix),ty=fade(v-iy);
  const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
  return mix(mix(hash(ix,iy),hash(ix+1,iy),tx),mix(hash(ix,iy+1),hash(ix+1,iy+1),tx),ty);
}

function elevation(x: number, y: number) {
  // Uneven displacement and several hill sizes break up the underlying grid
  // while retaining broad, connected bands instead of tiny scattered spots.
  const u=x+340*noise(x,y,5,31)+110*noise(x,y,11,73);
  const v=y+340*noise(x,y,5,97)+110*noise(x,y,11,137);
  return .5+.32*noise(u,v,7,17)+.14*noise(u+173,v-291,11,53)
    +.045*noise(u-317,v+119,19,113);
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
