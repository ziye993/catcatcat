import { coastSamples } from './coastSettings';
import { knotsOf, terrainPaintBounds, type TerrainIsland } from './terrain';
import { triangulateCoast } from './triangulateCoast';
import { MAP_WIDTH, MAP_HEIGHT, TERRAIN_BOUNDS } from './mapData';

export function buildTerrainMeshes(islands: TerrainIsland[]) {
  const positions:number[]=[], indices:number[]=[], uvs:number[]=[];
  const sides={positions:[] as number[],indices:[] as number[],colors:[] as number[]};
  const rings=islands.map(i=>coastSamples(knotsOf(i)));
  const bounds=terrainPaintBounds(islands);
  const point=(x:number,y:number,h:number)=>[(x-MAP_WIDTH/2)/100,h,(MAP_HEIGHT/2-y)/100];
  for(const ring of rings) {
    const offset=positions.length/3;
    indices.push(...triangulateCoast(ring).map(i=>i+offset));
    for(const p of ring){positions.push(...point(p.x,p.y,0));uvs.push((p.x-bounds.x)/(bounds.right-bounds.x),1-(p.y-bounds.y)/(bounds.bottom-bounds.y));}
    ring.forEach((a,i)=>{
      const b=ring[(i+1)%ring.length],base=sides.positions.length/3;
      sides.positions.push(...point(a.x,a.y,0),...point(b.x,b.y,0),...point(a.x,a.y,-.31),...point(b.x,b.y,-.31));
      sides.indices.push(base,base+2,base+1,base+1,base+2,base+3);
      const light=.92+.08*Math.sin(i*.31);
      for(const color of [[.86,.65,.37],[.86,.65,.37],[.65,.43,.26],[.65,.43,.26]])sides.colors.push(...color.map(c=>c*light),1);
    });
  }
  return {positions,indices,uvs,sides,rings};
}
