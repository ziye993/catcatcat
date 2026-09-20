import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Point } from '@catcatcat/shared';
import { coastPath, coastSamples, coastError, seaBounds } from '../core/coastSettings';
import { moveAnchor, moveHandle, insertOnLongest } from '../core/bezier';
import { TerrainPaint } from '../core/TerrainPaint';
import { TownSpritesLayer } from '../core/TownMapArt';
import { MATERIALS, resolveIslands, newIsland, containsIsland, containsRegion, brushPolygon, paintRegion,
  partitionIsland, findSharedBoundary, pullBoundary, type SharedBoundary,
  polygonPath, knotsOf, transformIsland, terrainCenter, type TerrainIsland, type TerrainMaterial } from '../core/terrain';
import type { TownLayout } from '../core/townLayout';
import './terrain-editor.css';

type Tool = 'select' | 'boundary' | 'island' | 'paint' | 'erase' | 'contour' | 'pan';
type Selection = { island: string; region?: string } | null;
type Node = { knot: number; handle?: 'in' | 'out' };
type Drag = { pointer: number; start: Point; last: Point; before: TerrainIsland[]; selection: Selection;
  mode: Tool; node?: Node; boundary?: SharedBoundary; changed: boolean; view: {x:number;y:number;w:number;h:number} };

export function TerrainEditor({ layout, onCommit, onSeaChange, undo, redo, canUndo, canRedo }: {
  layout: TownLayout; onCommit: (islands: TerrainIsland[]) => void;
  onSeaChange: (patch: Partial<NonNullable<TownLayout['coast']>>) => void;
  undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean;
}) {
  const [islands,setIslands]=useState(()=>resolveIslands(layout).map(partitionIsland));
  const live=useRef(islands); live.current=islands;
  const [selection,setSelection]=useState<Selection>(null);
  const [tool,setTool]=useState<Tool>('boundary');
  const [material,setMaterial]=useState<TerrainMaterial>('sand');
  const [radius,setRadius]=useState(90);
  const [smooth,setSmooth]=useState(true);
  const [showBuildings,setShowBuildings]=useState(true);
  const [cursor,setCursor]=useState<Point|null>(null);
  const [message,setMessage]=useState('按住两种地基的交界处拖动，两侧区域会同步扩大或缩小。');
  const sea=seaBounds(layout.coast,islands.map(i=>coastSamples(knotsOf(i))));
  const fitView=()=>{
    const points=islands.flatMap(i=>coastSamples(knotsOf(i)));
    const left=Math.min(sea.x,...points.map(p=>p.x)),top=Math.min(sea.y,...points.map(p=>p.y));
    const right=Math.max(sea.x+sea.width,...points.map(p=>p.x)),bottom=Math.max(sea.y+sea.height,...points.map(p=>p.y));
    return {x:left-80,y:top-80,w:right-left+160,h:bottom-top+160};
  };
  const [view,setView]=useState(fitView);
  const [activeNode,setActiveNode]=useState<Node|null>(null);
  const svg=useRef<SVGSVGElement>(null);
  const drag=useRef<Drag|null>(null);
  useEffect(()=>{
    const next=resolveIslands(layout).map(partitionIsland); live.current=next; setIslands(next);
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
  const commit=(next:TerrainIsland[])=>{const partitions=next.map(partitionIsland);update(partitions);onCommit(partitions);};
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
        const width=Math.max(100,Math.min(200000,v.w*Math.exp(e.deltaY*.001)));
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
    setMessage(region?'已删除区块，该区域恢复为岛屿底色。可撤销。':'已删除岛屿，建筑保留在原位。可撤销。');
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
    let boundary: SharedBoundary | undefined;
    setMessage('');
    const before=structuredClone(live.current);
    if(mode==='boundary') {
      const found=hit(p),island=live.current.find(i=>i.uid===found?.island);
      boundary=island&&findSharedBoundary(island,p,view.w/90);
      if(!island||!boundary){setMessage('请按住岛内两个区块的交界线拖动；笔刷大小控制影响范围。');return;}
      sel={island:island.uid,region:boundary.region};setSelection(sel);
    } else if(mode==='island') {
      if(islands.length>=64){setMessage('最多支持 64 座岛屿。');return;}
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
      const found=hit(p);sel=found?{island:found.island}:null;setSelection(sel);setActiveNode(null);
    }
    if(node)setActiveNode(node);
    drag.current={pointer:e.pointerId,start:p,last:p,before,selection:sel,mode,node,boundary,changed:mode==='paint'||mode==='erase'||mode==='island',view};
  }
  function move(e:PointerEvent<SVGSVGElement>) {
    const p=toPoint(e);setCursor(p);
    const d=drag.current;if(!d||d.pointer!==e.pointerId)return;
    if(d.mode==='pan') {
      setView(v=>({...v,x:v.x+d.start.x-p.x,y:v.y+d.start.y-p.y}));return;
    }
    const sel=d.selection;if(!sel)return;
    if(d.mode==='boundary'&&d.boundary) {
      if(Math.hypot(p.x-d.last.x,p.y-d.last.y)<1)return;
      try { update(patch(sel.island,i=>pullBoundary(i,d.boundary!,d.last,p,radius))); }
      catch {setMessage('此处边界过于复杂，请缩小拖动幅度后重试。');return;}
      d.last=p;
    } else if(d.mode==='island') {
      const r=Math.max(32,Math.min(40000,Math.hypot(p.x-d.start.x,p.y-d.start.y)));
      update(patch(sel.island,i=>({...i,knots:newIsland(d.start.x,d.start.y,r,i.name).knots})));
    } else if(d.mode==='paint'||d.mode==='erase') {
      if(Math.hypot(p.x-d.last.x,p.y-d.last.y)<Math.max(2,radius*.12))return;
      try { update(patch(sel.island,i=>paintRegion(i,sel.region!,material,brushPolygon(d.last,p,radius,smooth?1:0),d.mode==='erase'))); }
      catch {setMessage('此处轮廓无法合并，请撤销后重试。');return;}
      d.last=p;
    } else if(d.mode==='select') {
      if(sel.region){setMessage('区块不再独立移动，请使用“推拉边界”调整与相邻区域的分界线。');return;}
      const dx=p.x-d.start.x,dy=p.y-d.start.y;
      update(patch(sel.island,i=>transformIsland(i,q=>({x:q.x+dx,y:q.y+dy})),d.before));
    } else if(d.mode==='contour'&&d.node) {
      const node=d.node;
      update(patch(sel.island,i=>({...i,knots:node.handle?moveHandle(knotsOf(i),node.knot,node.handle,p,true):moveAnchor(knotsOf(i),node.knot,p)}),d.before));
    } else return;
    d.changed=true;
  }
  function end(e:PointerEvent<SVGSVGElement>,cancel=false) {
    const d=drag.current;if(!d||d.pointer!==e.pointerId)return;
    drag.current=null;
    if(svg.current?.hasPointerCapture(e.pointerId))svg.current.releasePointerCapture(e.pointerId);
    if(cancel){update(d.before);setSelection(null);return;}
    if(d.changed) {
      const error=d.mode==='paint'||d.mode==='erase'||d.mode==='boundary'?'':validate(live.current);
      if(error){update(d.before);setSelection(null);setMessage(error);return;}
      const next=live.current.map(partitionIsland);update(next);onCommit(next);
      if(d.mode==='island')setTool('select');
    }
  }
  function validate(next:TerrainIsland[]) {
    for(const i of next){
      const pts=coastSamples(knotsOf(i));
      if(pts.some(p=>Math.abs(p.x)>=90000||Math.abs(p.y)>=90000))return '超出可编辑坐标范围，本次调整已还原。';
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
    if(!selected||region)return;
    const center=terrainCenter(selected,region),fn=(p:Point)=>({x:center.x+(p.x-center.x)*factor,y:center.y+(p.y-center.y)*factor});
    const next=patch(selected.uid,i=>transformIsland(i,fn));
    const error=validate(next);if(error){setMessage(error);return;}commit(next);
  }
  function copy() {
    if(!selected||region||islands.length>=64)return;
    const copied=structuredClone(selected);copied.uid=crypto.randomUUID();copied.name+=' 副本';
    copied.regions.forEach(r=>r.uid=crypto.randomUUID());commit([...islands,copied]);setSelection({island:copied.uid});setMessage('已复制岛屿，请拖到新位置。');
  }
  function nodeAction(removeNode:boolean) {
    if(!selected||region)return;
    {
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
      <label>海面宽（px）<input type="number" min="100" max="100000" value={Math.round(sea.width)} onChange={e=>onSeaChange({autoSea:false,infiniteSea:false,seaWidth:Math.max(100,Number(e.target.value)),seaHeight:sea.height})}/></label>
      <label>海面高（px）<input type="number" min="100" max="100000" value={Math.round(sea.height)} onChange={e=>onSeaChange({autoSea:false,infiniteSea:false,seaHeight:Math.max(100,Number(e.target.value)),seaWidth:sea.width})}/></label>
      <button onClick={()=>onSeaChange({autoSea:true})}>海面自动包围所有岛屿</button>
      <div className="terrain-tool-grid">{([
        ['boundary','推拉边界'],['select','选择 / 移动岛屿'],['island','＋ 新增岛屿'],['paint','画笔 / 新增区块'],['erase','局部橡皮擦'],['contour','岛屿轮廓节点'],['pan','平移视图'],
      ] as [Tool,string][]).map(([id,label])=><button key={id} aria-pressed={tool===id} onClick={()=>{setTool(id);setActiveNode(null);setMessage('');if(id==='contour')setSelection(s=>s?{island:s.island}:s);}}>{label}</button>)}</div>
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
        <div className="terrain-tool-grid">{!region&&<><button onClick={()=>scale(1.1)}>放大 10%</button><button onClick={()=>scale(1/1.1)}>缩小 10%</button><button onClick={copy}>复制</button></>}{region&&<button onClick={()=>setTool('boundary')}>推拉边界</button>}<button className="terrain-delete" onClick={remove}>{region?'删除区块':'删除岛屿'}</button></div>
        {tool==='contour'&&!region&&<div className="terrain-tool-grid"><button onClick={()=>nodeAction(false)}>新增节点</button><button disabled={!activeNode} onClick={()=>nodeAction(true)}>删除节点</button></div>}
      </div>}
    </aside>
    <div className="terrain-viewport">
      <div className="terrain-viewbar"><button disabled={!canUndo} onClick={undo}>撤销</button><button disabled={!canRedo} onClick={redo}>重做</button><button onClick={()=>setView(fitView())}>适应地图</button><button onClick={()=>setView(v=>({...v,x:v.x+v.w*.1,y:v.y+v.h*.1,w:v.w*.8,h:v.h*.8}))}>＋</button><button onClick={()=>setView(v=>({...v,x:v.x-v.w*.125,y:v.y-v.h*.125,w:v.w*1.25,h:v.h*1.25}))}>−</button><label><input type="checkbox" checked={showBuildings} onChange={e=>setShowBuildings(e.target.checked)}/>显示建筑参考</label></div>
      <svg ref={svg} role="application" aria-label="地基编辑画布" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} onContextMenu={e=>e.preventDefault()} onPointerDown={e=>begin(e)} onPointerMove={move} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onPointerLeave={()=>{if(!drag.current)setCursor(null);}}>
        <rect x={sea.x} y={sea.y} width={sea.width} height={sea.height} fill="#b6d7df" stroke="#6a929d" strokeDasharray="12 10" strokeWidth="2"/>
        <text x={view.x+20} y={view.y+30*view.w/1000} fontSize={14*view.w/1000} fill="#365969" pointerEvents="none">海面 {Math.round(sea.width)} × {Math.round(sea.height)} px · 海面边框不限制岛屿大小</text>
        <TerrainPaint islands={islands} prefix="edit-terrain"><TownSpritesLayer sprites={layout.sprites} pieces="only"/></TerrainPaint>
        {showBuildings&&<g opacity=".45" pointerEvents="none"><TownSpritesLayer sprites={layout.sprites} pieces="skip"/></g>}
        {selected&&<path pointerEvents="none" d={region?polygonPath(region.polygons):coastPath(knotsOf(selected))} fill="none" stroke="#a64c26" strokeWidth={stroke*2} strokeDasharray={`${stroke*6} ${stroke*4}`}/>}
        {tool==='contour'&&selected&&!region&&knotsOf(selected).map((k,index)=><g key={index}>
          <path d={`M ${k.hIn.x} ${k.hIn.y} L ${k.p.x} ${k.p.y} L ${k.hOut.x} ${k.hOut.y}`} fill="none" stroke="#b36532" strokeWidth={stroke}/>
          {(['in','out'] as const).map(handle=>{const p=handle==='in'?k.hIn:k.hOut;return <circle key={handle} cx={p.x} cy={p.y} r={stroke*4} fill="#fff" stroke="#b36532" strokeWidth={stroke} onPointerDown={e=>{e.stopPropagation();begin(e,{knot:index,handle});}}/>;})}
          <rect x={k.p.x-stroke*4} y={k.p.y-stroke*4} width={stroke*8} height={stroke*8} fill={activeNode&&'knot' in activeNode&&activeNode.knot===index?'#ff914d':'#fff'} stroke="#a64c26" strokeWidth={stroke} onPointerDown={e=>{e.stopPropagation();begin(e,{knot:index});}}/>
        </g>)}
        {cursor&&(tool==='paint'||tool==='erase'||tool==='boundary')&&<circle pointerEvents="none" cx={cursor.x} cy={cursor.y} r={radius} fill={tool==='boundary'?'none':tool==='erase'?'#fff':MATERIALS[material].color} fillOpacity=".25" stroke={tool==='erase'?'#bd4938':'#775537'} strokeWidth={stroke*1.5}/>}
      </svg>
      <div className="terrain-status" role="status">{message||({boundary:'按住交界线推拉，两侧同步变化；笔刷大小控制影响范围。',select:'点击选择；整座岛屿可拖动，区块请用推拉边界；Delete 删除。',island:'在地图内按住并拖动确定岛屿大小。',paint:'涂绘替换该位置的原有材质，区块之间不重叠。',erase:'擦除选中的区块，恢复岛屿底色；不挖空岛屿。',contour:'拖动节点修改岛屿外轮廓，圆形手柄调整曲率。',pan:'拖动平移；也可在任意工具下按住右键拖动。'}[tool])}{stranded>0&&<span> · {stranded} 个物件可能位于陆地外，建筑位置已保留。</span>}</div>
    </div>
  </div>;
}
