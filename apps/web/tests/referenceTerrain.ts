import { DEFAULT_MAP_CONFIG, type GameMap } from '@catcatcat/shared';
import { pointsToCoastKnots } from '../src/core/coastSettings';
import { brushPolygon, newIsland, paintRegion } from '../src/core/terrain';
import { layoutFinish, layoutSpawns } from '../src/core/townLayout';

/** Example editable geometry inspired by the supplied land reference, without rivers. */
export function referenceTerrain(): GameMap {
  let main=newIsland(1280,720,500,'主岛');
  main.knots=pointsToCoastKnots([
    [440,300],[690,210],[890,150],[1110,215],[1380,125],[1620,205],[1950,180],
    [2040,335],[2210,455],[2140,635],[2220,845],[2070,935],[2160,1175],
    [1950,1250],[1660,1190],[1510,1280],[1270,1210],[1040,1290],[750,1225],
    [580,1070],[425,960],[490,790],[380,645],[530,505],
  ].map(([x,y])=>({x,y})));
  main=paintRegion(main,'reference-sand','sand',brushPolygon({x:470,y:960},{x:1220,y:1240},310),false);
  main=paintRegion(main,'reference-snow','snow',brushPolygon({x:590,y:210},{x:990,y:320},235),false);
  main=paintRegion(main,'reference-snow','snow',brushPolygon({x:670,y:310},{x:770,y:475},160),false);
  const islands=[main,...[[240,340,62],[390,100,45],[2300,200,58],[2380,1060,62],[1290,1380,42],[235,1150,50]].map(([x,y,r],n)=>newIsland(x,y,r,`小岛 ${n+1}`))];
  const layout={islands,sprites:[],rivers:[]};
  return {id:'local-reference',name:'黄绿白岛群示例',width:2560,height:1440,maxPlayers:4,config:DEFAULT_MAP_CONFIG,
    elements:{layout,spawns:layoutSpawns(layout),finish:layoutFinish(layout),supplies:[],decors:[]},createdAt:'',updatedAt:''};
}
