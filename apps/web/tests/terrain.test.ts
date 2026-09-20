import assert from 'node:assert/strict';
import { test } from 'node:test';
import { brushPolygon, containsIsland, containsRegion, newIsland, paintRegion, parseIslands,
  resolveIslands, transformIsland, terrainCenter } from '../src/core/terrain';
import { cloneLayout, layoutFinish, layoutSpawns, parseTownLayout, type TownLayout } from '../src/core/townLayout';
import { circularCoast } from '../src/core/coastSettings';
import { buildTerrainMeshes } from '../src/core/terrainMesh';
import { referenceTerrain } from './referenceTerrain';
import {seaBounds} from '../src/core/coastSettings';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine';
import {Scene} from '@babylonjs/core/scene';
import {createOcean} from '../src/core/ocean';

test('sea dimensions update live and finite sea disables the infinite background',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),ocean=createOcean(scene);
  const settings={autoSea:false,infiniteSea:false,seaWidth:8000,seaHeight:4000};
  ocean.setSettings(settings,[]);
  const water=scene.getMeshByName('ocean-water')!;
  assert.equal(water.scaling.x,80);assert.equal(water.scaling.z,40);
  assert.equal(scene.getMeshByName('ocean-horizon')!.isEnabled(),false);
  ocean.setSettings({...settings,infiniteSea:true},[]);
  assert.equal(scene.getMeshByName('ocean-horizon')!.isEnabled(),true);
  ocean.setSettings({...settings,seaWidth:6000,seaHeight:3000},[]);
  assert.equal(water.scaling.x,60);assert.equal(water.scaling.z,30);
  scene.dispose();engine.dispose();
});
test('automatic sea bounds include islands outside the former fixed rectangle',()=>{
  const bounds=seaBounds(undefined,[[{x:-3000,y:-2000},{x:7000,y:5000}]]);
  assert(bounds.x< -3000&&bounds.y< -2000);
  assert(bounds.x+bounds.width>7000&&bounds.y+bounds.height>5000);
});
import clipping, {type MultiPolygon} from 'polygon-clipping';
import {partitionIsland, findSharedBoundary, pullBoundary, islandPolygon} from '../src/core/terrain';

const rectangle=(x:number,y:number,w:number,h:number):MultiPolygon=>[[[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]]]];
const area=(polygons:MultiPolygon)=>polygons.reduce((sum,poly)=>sum+poly.reduce((total,ring,index)=>{
  let a=0;for(let i=0;i<ring.length-1;i++)a+=ring[i][0]*ring[i+1][1]-ring[i+1][0]*ring[i][1];
  return total+(index===0?1:-1)*Math.abs(a/2);
},0),0);
test('painting and legacy migration produce exclusive visible partitions',()=>{
  const island=newIsland(500,500,300,'分区');
  island.regions=[{uid:'a',material:'sand',polygons:rectangle(350,350,200,200)},
    {uid:'b',material:'snow',polygons:rectangle(450,350,200,200)}];
  const migrated=partitionIsland(island);
  assert.equal(area(clipping.intersection(...migrated.regions.map(r=>r.polygons) as [MultiPolygon,MultiPolygon])),0);
  assert.equal(area(migrated.regions[0].polygons),20000);
  const painted=paintRegion(migrated,'c','grass',rectangle(400,400,200,100),false);
  for(let i=0;i<painted.regions.length;i++)for(let j=i+1;j<painted.regions.length;j++)
    assert.equal(area(clipping.intersection(painted.regions[i].polygons,painted.regions[j].polygons)),0);
});
test('shared boundary push and pull conserve the pair domain and leave third regions and coast fixed',()=>{
  const island=newIsland(500,500,300,'分区');
  island.regions=[{uid:'a',material:'sand',polygons:rectangle(350,350,150,300)},
    {uid:'b',material:'snow',polygons:rectangle(500,350,150,300)},
    {uid:'c',material:'grass',polygons:rectangle(400,700,80,30)}];
  const boundary=findSharedBoundary(island,{x:500,y:500},10)!;
  assert(boundary.neighbor);
  for(const x of [450,550]) {
    const moved=pullBoundary(island,boundary,{x:500,y:500},{x,y:500},90);
    assert.equal(area(clipping.intersection(moved.regions[0].polygons,moved.regions[1].polygons)),0);
    assert(Math.abs(area(clipping.union(moved.regions[0].polygons,moved.regions[1].polygons))-90000)<.001);
    assert.equal(containsRegion(moved.regions[0],{x:510,y:500}),x===550);
    assert.deepEqual(moved.regions[2],island.regions[2]);
    assert.deepEqual(moved.knots,island.knots);
    assert.deepEqual(parseIslands(JSON.parse(JSON.stringify([moved]))),[moved]);
  }
  assert.equal(area(island.regions[0].polygons),45000);
});
test('boundary against implicit base moves without changing island outline',()=>{
  const island=newIsland(500,500,300,'分区');
  island.regions=[{uid:'a',material:'sand',polygons:rectangle(350,350,150,300)}];
  const boundary=findSharedBoundary(island,{x:500,y:500},10)!;
  assert.equal(boundary.neighbor,undefined);
  const moved=pullBoundary(island,boundary,{x:500,y:500},{x:550,y:500},90);
  assert(containsRegion(moved.regions[0],{x:530,y:500}));
  assert.equal(area(clipping.difference(moved.regions[0].polygons,islandPolygon(island))),0);
  assert.equal(findSharedBoundary(island,{x:800,y:500},10),undefined);
});

test('legacy coastline migration preserves geometry and buildings',()=>{
  const coast=circularCoast(700,500,300);
  const sprites=[{uid:'house',id:'house-cat',x:700,y:500,width:80}];
  const old:TownLayout={coast,sprites,rivers:[]};
  const migrated={...old,islands:resolveIslands(old)};
  assert.deepEqual(migrated.islands[0].knots,coast.knots);
  assert.deepEqual(migrated.sprites,sprites);
  assert.deepEqual(resolveIslands({...old,islands:[]}),[]);
});

test('continuous painting joins fast brush samples and clips to island',()=>{
  let island=newIsland(500,500,250,'主岛');
  island=paintRegion(island,'sand','sand',brushPolygon({x:400,y:500},{x:850,y:500},60),false);
  assert.equal(island.regions.length,1);
  assert(containsRegion(island.regions[0],{x:550,y:500}));
  assert(!containsRegion(island.regions[0],{x:790,y:500}));
  island=paintRegion(island,'sand','sand',brushPolygon({x:500,y:500},{x:500,y:650},60),false);
  assert.equal(island.regions.length,1);
  assert(containsRegion(island.regions[0],{x:500,y:620}));
});

test('local erase preserves holes, supports split regions and removes fully erased regions',()=>{
  let island=newIsland(500,500,300,'主岛');
  island=paintRegion(island,'snow','snow',brushPolygon({x:500,y:500},{x:500,y:500},150),false);
  island=paintRegion(island,'snow','snow',brushPolygon({x:500,y:500},{x:500,y:500},30),true);
  assert.equal(island.regions[0].polygons[0].length,2);
  assert(!containsRegion(island.regions[0],{x:500,y:500}));
  assert(containsRegion(island.regions[0],{x:580,y:500}));
  island=paintRegion(island,'snow','snow',brushPolygon({x:500,y:300},{x:500,y:700},20),true);
  assert.equal(island.regions[0].polygons.length,2);
  island=paintRegion(island,'snow','snow',brushPolygon({x:500,y:500},{x:500,y:500},300),true);
  assert.equal(island.regions.length,0);
});

test('JSON round trip preserves every island, cut-out, material and independent undo snapshot',()=>{
  let first=newIsland(500,500,250,'草地岛');
  first=paintRegion(first,'snow','snow',brushPolygon({x:500,y:500},{x:500,y:500},100),false);
  first=paintRegion(first,'snow','snow',brushPolygon({x:500,y:500},{x:500,y:500},25),true);
  const second=newIsland(1200,500,100,'小岛');second.material='sand';
  const layout:TownLayout={islands:[first,second],sprites:[],rivers:[]};
  const restored=parseTownLayout(JSON.stringify(layout));
  assert.deepEqual(restored?.islands,layout.islands);
  const undo=cloneLayout(layout);layout.islands![0].regions[0].polygons[0][0][0][0]+=99;
  assert.notDeepEqual(undo.islands,layout.islands);
  assert.throws(()=>parseIslands([{...first,material:'invalid'}]));
  assert.equal(parseTownLayout({...layout,islands:[{...first,knots:[]}]}),null);
});

test('island movement carries its terrain and regenerated default start/finish positions',()=>{
  let island=newIsland(400,400,180,'岛屿');
  island=paintRegion(island,'sand','sand',brushPolygon({x:400,y:400},{x:420,y:420},40),false);
  const moved=transformIsland(island,p=>({x:p.x+800,y:p.y+300}));
  assert.deepEqual(terrainCenter(moved),{x:1200,y:700});
  assert(containsRegion(moved.regions[0],{x:1200,y:700}));
  const layout:TownLayout={islands:[moved],sprites:[],rivers:[]};
  assert(layoutSpawns(layout).every(p=>containsIsland(moved,p)));
  assert(containsIsland(moved,layoutFinish(layout)));
});

test('separate islands produce disconnected 3D surfaces and cliffs, with no phantom land between',()=>{
  const islands=[newIsland(400,400,120,'一'),newIsland(1600,800,80,'二')];
  const mesh=buildTerrainMeshes(islands);
  const vertexCount=mesh.rings.reduce((n,r)=>n+r.length,0);
  assert.equal(mesh.positions.length,vertexCount*3);
  assert.equal(mesh.indices.length,(vertexCount-2*islands.length)*3);
  assert.equal(mesh.sides.indices.length,vertexCount*6);
  const first=mesh.rings[0].length;
  for(let i=0;i<mesh.indices.length;i+=3){
    const triangle=mesh.indices.slice(i,i+3);
    assert(triangle.every(v=>v<first)||triangle.every(v=>v>=first));
  }
  assert.deepEqual(buildTerrainMeshes([]).positions,[]);
});

test('reference-like organic main island and six satellite islands survive save/load and triangulation',()=>{
  const map=referenceTerrain();
  const layout=parseTownLayout(JSON.stringify(map.elements.layout))!;
  assert.equal(layout.islands?.length,7);
  assert.equal(layout.islands![0].regions.length,2);
  assert(buildTerrainMeshes(layout.islands!).indices.length>0);
  assert(layoutSpawns(layout).every(p=>containsIsland(layout.islands![0],p)));
});
