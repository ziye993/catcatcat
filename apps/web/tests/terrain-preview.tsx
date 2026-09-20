// Local Vite test harness. Not an application route or production build entry.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { MapEditor } from '../src/admin/MapEditor';
import { DEFAULT_MAP_CONFIG, type GameMap } from '@catcatcat/shared';
import { parseTownLayout } from '../src/core/townLayout';
import '../src/styles.css';
import '../src/cozy.css';
import '../src/ui/ui-states.css';
import '../src/pages/figma-screens.css';
import '../src/pages/meta.css';
import { referenceTerrain } from './referenceTerrain';

function Preview() {
  const [saved,setSaved]=useState<GameMap|null>(()=>new URLSearchParams(location.search).has('sample')?referenceTerrain():null);
  const [editing,setEditing]=useState(true);
  return editing ? <MapEditor initial={saved} onCancel={()=>setEditing(false)} onSave={async body=>{
    const copy=JSON.parse(JSON.stringify(body));
    if(!parseTownLayout(copy.elements.layout))throw new Error('保存后的地图无法重新解析');
    setSaved({...copy,id:'local-terrain-test',createdAt:'',updatedAt:'',config:{...DEFAULT_MAP_CONFIG,...copy.config}});
    setEditing(false);
  }}/> : <main style={{padding:32,fontFamily:'sans-serif'}}><h1>本地保存验收</h1><p>此测试页面仅在内存中模拟保存，不写入正式地图。</p><p role="status">已保存 {saved?.elements.layout?.islands?.length??0} 座岛屿，{saved?.elements.layout?.islands?.reduce((n,i)=>n+i.regions.length,0)??0} 个区块</p><button onClick={()=>setEditing(true)}>重新加载已保存地图</button><pre>{JSON.stringify(saved?.elements.layout,null,2)}</pre></main>;
}
createRoot(document.getElementById('root')!).render(<BrowserRouter><Preview/></BrowserRouter>);
