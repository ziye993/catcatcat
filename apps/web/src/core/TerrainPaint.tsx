import { coastPath } from './coastSettings';
import type { ReactNode } from 'react';
import { MATERIALS, knotsOf, polygonPath, type TerrainIsland, type TerrainMaterial } from './terrain';
import { TERRAIN_CONTOURS } from './terrainContours';

const CONTOUR_COLORS: Record<TerrainMaterial, string[]> = {
  grass: ['#a3cd59', '#8dc05c', '#77b363'],
  sand: ['#ffd17c', '#f8c16b', '#edb45f'],
  snow: ['#e5eef8', '#d7e5f4', '#c9dcee'],
};

/** Broad nested colour bands shared by the editor and the 3D ground texture. */
export function TerrainPaint({ islands, prefix = 'terrain', children }: { islands: TerrainIsland[]; prefix?: string; children?: ReactNode }) {
  return <g>
    <defs>{(Object.keys(MATERIALS) as TerrainMaterial[]).map(material => {
      const palette=MATERIALS[material];
      return <pattern key={material} id={`${prefix}-${material}`} width="4096" height="3072" patternUnits="userSpaceOnUse">
        <rect width="4096" height="3072" fill={material === 'grass' ? '#b4d75e' : material === 'sand' ? '#ffde94' : palette.color}/>
        {TERRAIN_CONTOURS.map((d,i)=><path key={i} d={d} fill={CONTOUR_COLORS[material][i]} fillRule="evenodd"/>)}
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
