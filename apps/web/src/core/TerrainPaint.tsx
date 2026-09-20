import { coastPath } from './coastSettings';
import type { ReactNode } from 'react';
import { MATERIALS, knotsOf, polygonPath, type TerrainIsland, type TerrainMaterial } from './terrain';

/** Stable painterly patches shared by the top-down editor and the 3D ground texture. */
export function TerrainPaint({ islands, prefix = 'terrain', children }: { islands: TerrainIsland[]; prefix?: string; children?: ReactNode }) {
  return <g>
    <defs>{(Object.keys(MATERIALS) as TerrainMaterial[]).map(material => {
      const palette=MATERIALS[material];
      return <pattern key={material} id={`${prefix}-${material}`} width="480" height="400" patternUnits="userSpaceOnUse">
        <rect width="480" height="400" fill={palette.color}/>
        {Array.from({length:14},(_,i)=>{
          const x=(i*137+43)%480,y=(i*89+17)%400,rx=55+(i*23)%75,ry=35+(i*19)%55;
          const points=Array.from({length:12},(_,j)=>{
            const a=j/12*Math.PI*2,r=1+Math.sin(j*2.3+i)*.17;
            return {x:x+Math.cos(a)*rx*r,y:y+Math.sin(a)*ry*r};
          });
          const d=points.map((p,j)=>{
            const n=points[(j+1)%points.length];
            return `Q ${p.x} ${p.y} ${(p.x+n.x)/2} ${(p.y+n.y)/2}`;
          }).join(' ');
          const last=points[11],first=points[0];
          return <g key={i}>{[-480,0,480].flatMap(dx=>[-400,0,400].map(dy=><path key={`${dx}-${dy}`} transform={`translate(${dx} ${dy})`} d={`M ${(last.x+first.x)/2} ${(last.y+first.y)/2} ${d} Z`} fill={palette.tones[i%3]} opacity=".38"/>))}</g>;
        })}
      </pattern>;
    })}</defs>
    {islands.map((island,index)=>{
      const d=coastPath(knotsOf(island)),clip=`${prefix}-island-${index}`;
      return <g key={island.uid}>
        <defs><clipPath id={clip}><path d={d}/></clipPath></defs>
        <g clipPath={`url(#${clip})`}>
          <path d={d} fill={`url(#${prefix}-${island.material})`}/>
          {children}
          {island.regions.map(r=><path key={r.uid} d={polygonPath(r.polygons)} fillRule="evenodd" fill={`url(#${prefix}-${r.material})`}/>)}
          <path d={d} fill="none" stroke="#ffdfa0" strokeWidth="30" strokeLinejoin="round"/>
          <path d={d} fill="none" stroke="#fff0c5" strokeWidth="8"/>
        </g>
      </g>;
    })}
  </g>;
}
