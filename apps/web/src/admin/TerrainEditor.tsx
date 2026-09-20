import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Point } from '@catcatcat/shared';
import { MAP_WIDTH, MAP_HEIGHT } from '../core/mapData';
import { coastPath, coastSamples, coastError } from '../core/coastSettings';
import { moveAnchor, moveHandle, insertOnLongest } from '../core/bezier';
import { TerrainPaint } from '../core/TerrainPaint';
import { TownSpritesLayer } from '../core/TownMapArt';
import { MATERIALS, resolveIslands, newIsland, containsIsland, containsRegion, brushPolygon, paintRegion,
  polygonPath, knotsOf, transformIsland, transformRegion, terrainCenter, type TerrainIsland, type TerrainMaterial } from '../core/terrain';
import type { TownLayout } from '../core/townLayout';
import './terrain-editor.css';

type Tool = 'select' | 'island' | 'paint' | 'erase' | 'contour' | 'pan';
type Selection = { island: string; region?: string } | null;
type Node = { knot: number; handle?: 'in' | 'out' } | { polygon: number; ring: number; vertex: number };
type Drag = { pointer: number; start: Point; last: Point; before: TerrainIsland[]; selection: Selection;
  mode: Tool; node?: Node; changed: boolean; view: {x:number;y:number;w:number;h:number} };
const initialView = { x:-80, y:-80, w:MAP_WIDTH+160, h:MAP_HEIGHT+160 };

export function TerrainEditor({ layout, onCommit, undo, redo, canUndo, canRedo }: {
  layout: TownLayout; onCommit: (islands: TerrainIsland[]) => void;
  undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean;
}) {
  const [islands,setIslands]=useState(()=>resolveIslands(layout));
  const live=useRef(islands); live.current=islands;
  const [selection,setSelection]=useState<Selection>(null);
  const [tool,setTool]=useState<Tool>('select');
  const [material,setMaterial]=useState<TerrainMaterial>('sand');
  const [radius,setRadius]=useState(90);
  const [smooth,setSmooth]=useState(true);
  const [showBuildings,setShowBuildings]=useState(true);
  const [cursor,setCursor]=useState<Point|null>(null);
  const [message,setMessage]=useState('先新增岛屿，或选中现有岛屿后涂绘地基。');
  const [view,setView]=useState(initialView);
  const [activeNode,setActiveNode]=useState<Node|null>(null);
  const svg=useRef<SVGSVGElement>(null);
  const drag=useRef<Drag|null>(null);
  useEffect(()=>{
    const next=resolveIslands(layout); live.current=next; setIslands(next);
    setSelection(current=>{
      if(!current)return null;
      const island=next.find(i=>i.uid===current.island);
      return island&&(!current.region||island.regions.some(r=>r.uid===current.region))?current:null;
    });
  },[layout]);
  useEffect(()=>setActiveNode(null),[selection?.island,selection?.region]);
  const selected=islands.find(i=>i.uid===selection?.island);
  const region=selected?.regions.find(r=>r.uid===selection?.region);
  const update=(next:TerrainIsland[])=>{live.current=next;setIslands(next);};
  const commit=(next:TerrainIsland[])=>{update(next);onCommit(next);};
  const patch=(uid:string,fn:(i:TerrainIsland)=>TerrainIsland, source=live.current)=>source.map(i=>i.uid===uid?fn(i):i);
  const toPoint=(e:{clientX:number;clientY:number})=>{
    const matrix=svg.current?.getScreenCTM();
    if (!matrix) return {x:0,y:0};
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse()); return {x:p.x,y:p.y};
  };
  useEffect(()=>{
    const element=svg.current;if(!element)return;
    const wheel=(e:WheelEvent)=>{
      e.preventDefault();
      const p=toPoint(e);
      setView(v=>{
        const width=Math.max(320,Math.min(MAP_WIDTH*4,v.w*Math.exp(e.deltaY*.001)));
        const factor=width/v.w;
        return {x:p.x-(p.x-v.x)*factor,y:p.y-(p.y-v.y)*factor,w:width,h:v.h*factor};
      });
    };
    element.addEventListener('wheel',wheel,{passive:false});
    return()=>element.removeEventListener('wheel',wheel);
  },[]);
  const hit=(p:Point):Selection=>{
    const island=[...live.current].reverse().find(i=>containsIsland(i,p));
    if(!island)return null;
    const r=[...island.regions].reverse().find(r=>containsRegion(r,p));
    return {island:island.uid,region:r?.uid};
  };
  function remove() {
    if(!selected)return;
    commit(region?patch(selected.uid,i=>({...i,regions:i.regions.filter(r=>r.uid!==region.uid)}))
      :live.current.filter(i=>i.uid!==selected.uid));
    setSelection(region?{island:selected.uid}:null);setActiveNode(null);
    setMessage(region?'已删除区块，露出下方地基。可撤销。':'已删除岛屿，建筑保留在原位。可撤销。');
  }
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if((e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable="true"]'))return;
      if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();remove();}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo();}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();redo();}
      if(e.key==='Escape'){if(drag.current){update(drag.current.before);drag.current=null;setSelection(null);}setTool('select');setActiveNode(null);}
    };
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  });
  function begin(e:PointerEvent<SVGElement>, node?:Node) {
    if(e.button!==0&&e.button!==1&&e.button!==2)return;
    e.preventDefault();svg.current?.setPointerCapture(e.pointerId);
    const p=toPoint(e),mode=e.button!==0||e.shiftKey?'pan':tool;
    let sel=selection;
    setMessage('');
    const before=structuredClone(live.current);
    if(mode==='island') {
      if(islands.length>=64){setMessage('最多支持 64 座岛屿。');return;}
      if(p.x<32||p.y<32||p.x>MAP_WIDTH-32||p.y>MAP_HEIGHT-32){setMessage('请在地图边界内新增岛屿。');return;}
      const island=newIsland(p.x,p.y,32,`岛屿 ${islands.length+1}`);
      sel={island:island.uid};update([...before,island]);setSelection(sel);
    } else if(mode==='paint'||mode==='erase') {
      const found=hit(p);
      const island=found&&live.current.find(i=>i.uid===found.island);
      if(!island){setMessage('请在岛屿陆地上涂绘。');return;}
      const current=selection?.island===island.uid?island.regions.find(r=>r.uid===selection.region):undefined;
      const target=mode==='erase'?(current??island.regions.find(r=>r.uid===found?.region))
        :(current?.material===material?current:undefined);
      if(mode==='erase'&&!target){setMessage('先选中要擦除的材质区块；岛屿底色不能擦除。');return;}
      sel={island:island.uid,region:target?.uid??crypto.randomUUID()};setSelection(sel);
      update(patch(island.uid,i=>paintRegion(i,sel!.region!,material,brushPolygon(p,p,radius,smooth?1:0),mode==='erase')));
    } else if(mode==='select') {
      const found=hit(p);
      // Selecting an island in the list keeps whole-island dragging available over its regions.
      sel=selection&&!selection.region&&found?.island===selection.island?selection:found;
      setSelection(sel);setActiveNode(null);
    } else if(mode==='contour'&&!node) {
      sel=hit(p);setSelection(sel);setActiveNode(null);
    }
    if(node)setActiveNode(node);
    drag.current={pointer:e.pointerId,start:p,last:p,before,selection:sel,mode,node,changed:mode==='paint'||mode==='erase'||mode==='island',view};
  }
  function move(e:PointerEvent<SVGSVGElement>) {
    const p=toPoint(e);setCursor(p);
    const d=drag.current;if(!d||d.pointer!==e.pointerId)return;
    if(d.mode==='pan') {
      setView(v=>({...v,x:v.x+d.start.x-p.x,y:v.y+d.start.y-p.y}));return;
    }
    const sel=d.selection;if(!sel)return;
    if(d.mode==='island') {
      const r=Math.max(32,Math.min(Math.hypot(p.x-d.start.x,p.y-d.start.y),d.start.x,d.start.y,MAP_WIDTH-d.start.x,MAP_HEIGHT-d.start.y));
      update(patch(sel.island,i=>({...i,knots:newIsland(d.start.x,d.start.y,r,i.name).knots})));
    } else if(d.mode==='paint'||d.mode==='erase') {
      if(Math.hypot(p.x-d.last.x,p.y-d.last.y)<Math.max(2,radius*.12))return;
      try { update(patch(sel.island,i=>paintRegion(i,sel.region!,material,brushPolygon(d.last,p,radius,smooth?1:0),d.mode==='erase'))); }
      catch {setMessage('此处轮廓无法合并，请撤销后重试。');return;}
      d.last=p;
    } else if(d.mode==='select') {
      const dx=p.x-d.start.x,dy=p.y-d.start.y;
      update(patch(sel.island,i=>sel.region?{...i,regions:i.regions.map(r=>r.uid===sel.region?transformRegion(r,q=>({x:q.x+dx,y:q.y+dy})):r)}
        :transformIsland(i,q=>({x:q.x+dx,y:q.y+dy})),d.before));
    } else if(d.mode==='contour'&&d.node) {
      const node=d.node;
      update(patch(sel.island,i=>{
        if('knot' in node) return {...i,knots:node.handle?moveHandle(knotsOf(i),node.knot,node.handle,p,true):moveAnchor(knotsOf(i),node.knot,p)};
        return {...i,regions:i.regions.map(r=>{
          if(r.uid!==sel.region)return r;
          const polygons=structuredClone(r.polygons),ring=polygons[node.polygon][node.ring];
          ring[node.vertex]=[p.x,p.y];if(node.vertex===0)ring[ring.length-1]=[p.x,p.y];
          return {...r,polygons};
        })};
      },d.before));
    } else return;
    d.changed=true;
  }
  function end(e:PointerEvent<SVGSVGElement>,cancel=false) {
    const d=drag.current;if(!d||d.pointer!==e.pointerId)return;
    drag.current=null;
    if(svg.current?.hasPointerCapture(e.pointerId))svg.current.releasePointerCapture(e.pointerId);
    if(cancel){update(d.before);setSelection(null);return;}
    if(d.changed) {
      const error=d.mode==='paint'||d.mode==='erase'?'':validate(live.current);
      if(error){update(d.before);setSelection(null);setMessage(error);return;}
      onCommit(live.current);
      if(d.mode==='island')setTool('select');
    }
  }
  function validate(next:TerrainIsland[]) {
    for(const i of next){
      const pts=coastSamples(knotsOf(i));
      if(pts.some(p=>p.x<0||p.y<0||p.x>MAP_WIDTH||p.y>MAP_HEIGHT))return '岛屿需留在地图边界内，本次调整已还原。';
      const error=coastError(knotsOf(i),1000);if(error)return error+' 本次调整已还原。';
      for(const r of i.regions)for(const poly of r.polygons)for(const ring of poly){
        // Reject crossing edges after manual node edits instead of silently changing a cut-out.
        const cross=(a:number[],b:number[],c:number[])=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
        for(let a=0;a<ring.length-1;a++)for(let b=a+2;b<ring.length-1;b++){
          if(a===0&&b===ring.length-2)continue;
          if(cross(ring[a],ring[a+1],ring[b])*cross(ring[a],ring[a+1],ring[b+1])<0&&
            cross(ring[b],ring[b+1],ring[a])*cross(ring[b],ring[b+1],ring[a+1])<0)return '区块轮廓不能交叉，本次调整已还原。';
        }
      }
    }
    return '';
  }
  function scale(factor:number) {
    if(!selected)return;
    const center=terrainCenter(selected,region),fn=(p:Point)=>({x:center.x+(p.x-center.x)*factor,y:center.y+(p.y-center.y)*factor});
    const next=patch(selected.uid,i=>region?{...i,regions:i.regions.map(r=>r.uid===region.uid?transformRegion(r,fn):r)}:transformIsland(i,fn));
    const error=validate(next);if(error){setMessage(error);return;}commit(next);
  }
  function copy() {
    if(!selected)return;
    if(region){const copied=transformRegion(region,p=>({x:p.x+35,y:p.y+35}));copied.uid=crypto.randomUUID();
      commit(patch(selected.uid,i=>({...i,regions:[...i.regions,copied]})));setSelection({island:selected.uid,region:copied.uid});}
    else {if(islands.length>=64)return;const copied=structuredClone(selected);copied.uid=crypto.randomUUID();copied.name+=' 副本';
      copied.regions.forEach(r=>r.uid=crypto.randomUUID());commit([...islands,copied]);setSelection({island:copied.uid});setMessage('已复制岛屿，请拖到新位置。');}
  }
  function nodeAction(removeNode:boolean) {
    if(!selected)return;
    if(region&&activeNode&&'polygon' in activeNode){
      const n=activeNode,polygons=structuredClone(region.polygons),ring=polygons[n.polygon][n.ring];
      if(removeNode){if(ring.length<=4)return;ring.splice(n.vertex,1);ring[ring.length-1]=[...ring[0]];}
      else {const a=ring[n.vertex],b=ring[n.vertex+1];ring.splice(n.vertex+1,0,[(a[0]+b[0])/2,(a[1]+b[1])/2]);}
      const next=patch(selected.uid,i=>({...i,regions:i.regions.map(r=>r.uid===region.uid?{...r,polygons}:r)}));
      const error=validate(next);if(error){setMessage(error);return;}commit(next);setActiveNode(null);
    }else if(!region){
      let knots=knotsOf(selected);
      if(removeNode){if(!activeNode||!('knot' in activeNode)||knots.length<=3)return;knots=knots.filter((_,i)=>i!==activeNode.knot);}
      else {if(knots.length>=80)return;const inserted=insertOnLongest([...knots,knots[0]]);if(!inserted)return;knots=inserted.knots.slice(0,-1);}
      const next=patch(selected.uid,i=>({...i,knots})),error=validate(next);
      if(error){setMessage(error);return;}commit(next);setActiveNode(null);
    }
  }
  const stranded=layout.sprites.filter(s=>!['sky','land','water','hill','forest-hill','meadow','wave'].includes(s.id)&&
    !islands.some(i=>containsIsland(i,{x:s.x+s.width/2,y:s.y+s.width*.5}))).length;
  const stroke=view.w/900;
  return <div className="terrain-editor">
    <aside className="terrain-tools">
      <h2>地基编辑</h2><p>岛屿与黄绿白陆地区块</p>
      <div className="terrain-tool-grid">{([
        ['select','选择 / 移动'],['island','＋ 新增岛屿'],['paint','画笔 / 新增区块'],['erase','局部橡皮擦'],['contour','轮廓节点'],['pan','平移视图'],
      ] as [Tool,string][]).map(([id,label])=><button key={id} aria-pressed={tool===id} onClick={()=>{setTool(id);setActiveNode(null);}}>{label}</button>)}</div>
      <h3>地基材质</h3><div className="terrain-materials">{(Object.keys(MATERIALS) as TerrainMaterial[]).map(id=><button key={id} aria-pressed={material===id} onClick={()=>{setMaterial(id);setTool('paint');setSelection(s=>s?{island:s.island}:s);}}><i style={{background:MATERIALS[id].color}}/>{MATERIALS[id].name}</button>)}</div>
      <label>笔刷大小 <span>{radius*2}</span><input aria-label="笔刷大小" type="range" min="8" max="220" value={radius} onChange={e=>setRadius(Number(e.target.value))}/></label>
      <label className="terrain-check"><input type="checkbox" checked={smooth} onChange={e=>setSmooth(e.target.checked)}/>平滑笔刷边缘</label>
      <button onClick={()=>{setSelection(s=>s?{island:s.island}:s);setTool('paint');}}>另画一个独立区块</button>
      <h3>岛屿与区块 <span>{islands.length} 座</span></h3>
      <div className="terrain-tree">{islands.map(i=><div key={i.uid}>
        <button aria-pressed={selection?.island===i.uid&&!selection.region} onClick={()=>{setSelection({island:i.uid});setTool('select');setActiveNode(null);}}>🏝 {i.name}</button>
        {i.regions.map((r,n)=><button className="terrain-region-row" key={r.uid} aria-pressed={selection?.region===r.uid} onClick={()=>{setSelection({island:i.uid,region:r.uid});setTool('select');setActiveNode(null);}}><i style={{background:MATERIALS[r.material].color}}/>{MATERIALS[r.material].name}区块 {n+1}</button>)}
      </div>)}</div>
      {selected&&<div className="terrain-properties">
        <h3>{region?'区块属性':'岛屿属性'}</h3>
        {!region&&<label>岛屿名称<input aria-label="岛屿名称" value={selected.name} onChange={e=>commit(patch(selected.uid,i=>({...i,name:e.target.value})))}/></label>}
        <label>{region?'区块材质':'岛屿底色'}<select value={region?.material??selected.material} onChange={e=>commit(patch(selected.uid,i=>region?{...i,regions:i.regions.map(r=>r.uid===region.uid?{...r,material:e.target.value as TerrainMaterial}:r)}:{...i,material:e.target.value as TerrainMaterial}))}>{Object.entries(MATERIALS).map(([id,m])=><option key={id} value={id}>{m.name}</option>)}</select></label>
        <div className="terrain-tool-grid"><button onClick={()=>scale(1.1)}>放大 10%</button><button onClick={()=>scale(1/1.1)}>缩小 10%</button><button onClick={copy}>复制</button><button className="terrain-delete" onClick={remove}>{region?'删除区块':'删除岛屿'}</button></div>
        {tool==='contour'&&<div className="terrain-tool-grid"><button onClick={()=>nodeAction(false)}>新增节点</button><button disabled={!activeNode} onClick={()=>nodeAction(true)}>删除节点</button></div>}
      </div>}
    </aside>
    <div className="terrain-viewport">
      <div className="terrain-viewbar"><button disabled={!canUndo} onClick={undo}>撤销</button><button disabled={!canRedo} onClick={redo}>重做</button><button onClick={()=>setView(initialView)}>适应地图</button><button onClick={()=>setView(v=>({...v,x:v.x+v.w*.1,y:v.y+v.h*.1,w:v.w*.8,h:v.h*.8}))}>＋</button><button onClick={()=>setView(v=>({...v,x:v.x-v.w*.125,y:v.y-v.h*.125,w:v.w*1.25,h:v.h*1.25}))}>−</button><label><input type="checkbox" checked={showBuildings} onChange={e=>setShowBuildings(e.target.checked)}/>显示建筑参考</label></div>
      <svg ref={svg} role="application" aria-label="地基编辑画布" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} onContextMenu={e=>e.preventDefault()} onPointerDown={e=>begin(e)} onPointerMove={move} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onPointerLeave={()=>{if(!drag.current)setCursor(null);}}>
        <rect x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT} fill="#b6d7df" stroke="#6a929d" strokeDasharray="12 10" strokeWidth="2"/>
        <TerrainPaint islands={islands} prefix="edit-terrain"><TownSpritesLayer sprites={layout.sprites} pieces="only"/></TerrainPaint>
        {showBuildings&&<g opacity=".45" pointerEvents="none"><TownSpritesLayer sprites={layout.sprites} pieces="skip"/></g>}
        {selected&&<path pointerEvents="none" d={region?polygonPath(region.polygons):coastPath(knotsOf(selected))} fill="none" stroke="#a64c26" strokeWidth={stroke*2} strokeDasharray={`${stroke*6} ${stroke*4}`}/>}
        {tool==='contour'&&selected&&!region&&knotsOf(selected).map((k,index)=><g key={index}>
          <path d={`M ${k.hIn.x} ${k.hIn.y} L ${k.p.x} ${k.p.y} L ${k.hOut.x} ${k.hOut.y}`} fill="none" stroke="#b36532" strokeWidth={stroke}/>
          {(['in','out'] as const).map(handle=>{const p=handle==='in'?k.hIn:k.hOut;return <circle key={handle} cx={p.x} cy={p.y} r={stroke*4} fill="#fff" stroke="#b36532" strokeWidth={stroke} onPointerDown={e=>{e.stopPropagation();begin(e,{knot:index,handle});}}/>;})}
          <rect x={k.p.x-stroke*4} y={k.p.y-stroke*4} width={stroke*8} height={stroke*8} fill={activeNode&&'knot' in activeNode&&activeNode.knot===index?'#ff914d':'#fff'} stroke="#a64c26" strokeWidth={stroke} onPointerDown={e=>{e.stopPropagation();begin(e,{knot:index});}}/>
        </g>)}
        {tool==='contour'&&region&&region.polygons.flatMap((poly,pi)=>poly.flatMap((ring,ri)=>ring.slice(0,-1).map(([x,y],vi)=><circle key={`${pi}-${ri}-${vi}`} cx={x} cy={y} r={stroke*3} fill={activeNode&&'vertex' in activeNode&&activeNode.polygon===pi&&activeNode.ring===ri&&activeNode.vertex===vi?'#ff914d':'#fff'} stroke="#a64c26" strokeWidth={stroke} onPointerDown={e=>{e.stopPropagation();begin(e,{polygon:pi,ring:ri,vertex:vi});}}/>)))}
        {cursor&&(tool==='paint'||tool==='erase')&&<circle pointerEvents="none" cx={cursor.x} cy={cursor.y} r={radius} fill={tool==='erase'?'#fff':MATERIALS[material].color} fillOpacity=".25" stroke={tool==='erase'?'#bd4938':'#775537'} strokeWidth={stroke*1.5}/>}
      </svg>
      <div className="terrain-status" role="status">{message||({select:'点击选择，拖动移动；Delete 删除。',island:'在地图内按住并拖动确定岛屿大小。',paint:'拖动连续涂绘；选中同材质区块可继续扩展。',erase:'擦除选中的区块，露出下方地基；不挖空岛屿。',contour:'拖动节点修改轮廓，岛屿圆形手柄调整曲率。',pan:'拖动平移；也可在任意工具下按住右键拖动。'}[tool])}{stranded>0&&<span> · {stranded} 个物件可能位于陆地外，建筑位置已保留。</span>}</div>
    </div>
  </div>;
}
