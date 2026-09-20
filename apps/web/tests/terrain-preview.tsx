// Development editor using the same authenticated persistence API as /admin.
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { MapEditor } from '../src/admin/MapEditor';
import { type GameMap } from '@catcatcat/shared';
import { createMap, updateMap, getMap, fetchAdminMe } from '../src/api';
import { parseTownLayout } from '../src/core/townLayout';
import '../src/styles.css';
import '../src/cozy.css';
import '../src/ui/ui-states.css';
import '../src/pages/figma-screens.css';
import '../src/pages/meta.css';
import { referenceTerrain } from './referenceTerrain';

function LoadMap({id,onLoaded}:{id:string;onLoaded:(map:GameMap)=>void}) {
  const [error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    getMap(id).then(map=>{if(active)onLoaded(map);}).catch(e=>{if(active)setError(e instanceof Error?e.message:'读取失败');});
    return()=>{active=false;};
  },[id]);
  return <main style={{padding:32}}><p role="status">{error?`地图读取失败：${error}`:'正在从数据库读取地图…'}</p>{error&&<button onClick={()=>location.reload()}>重试</button>}</main>;
}

function SavedMap({saved,onLoaded}:{saved:GameMap|null;onLoaded:(map:GameMap|null)=>void}) {
  const [error,setError]=useState('');
  const id=new URLSearchParams(location.search).get('mapId');
  return <main style={{padding:32,fontFamily:'sans-serif'}}><h1>{id?'地图已持久化保存':'地图尚未写入数据库'}</h1>
    <p>{id?'已写入正式地图数据库，可在管理后台和地图列表中查看。':'点击继续编辑，然后保存地图，即可创建正式地图。'}</p>
    {id&&<p>地图 ID：{id}</p>}
    <p role="status">{saved?.elements.layout?.islands?.length??0} 座岛屿，{saved?.elements.layout?.islands?.reduce((n,i)=>n+i.regions.length,0)??0} 个区块</p>
    <button onClick={async()=>{try {setError('');onLoaded(id?await getMap(id):saved);}catch(e){setError(e instanceof Error?e.message:'读取失败');}}}>{id?'从数据库重新加载地图':'继续编辑'}</button>
    <p><a href="/admin" target="_blank" rel="noreferrer">打开地图管理 / 管理员登录（新标签页）</a></p>
    {error&&<p role="alert">{error}</p>}
  </main>;
}

function Preview() {
  const [saved,setSaved]=useState<GameMap|null>(()=>new URLSearchParams(location.search).has('sample')?referenceTerrain():null);
  const [editing,setEditing]=useState(true);
  const id=new URLSearchParams(location.search).get('mapId');
  if(id&&saved?.id!==id)return <LoadMap id={id} onLoaded={setSaved}/>;
  return editing ? <MapEditor initial={saved} onCancel={()=>setEditing(false)} onSave={async body=>{
    if(!parseTownLayout(body.elements.layout))throw new Error('地图地基数据无效，未保存');
    const token=localStorage.getItem('cat_admin_token')??'';
    if(!token)throw new Error('请在新标签页打开 /admin 登录管理员，再回到此页保存。当前编辑内容仍保留，请勿刷新。');
    await fetchAdminMe(token);
    const map=id?await updateMap(token,id,body):await createMap(token,body);
    // Record the server ID immediately so a retry updates, rather than creates a duplicate.
    const url=new URL(location.href);url.searchParams.set('mapId',map.id);url.searchParams.delete('sample');
    history.replaceState(null,'',url);
    setSaved(map);
    setEditing(false);
  }}/> : <SavedMap saved={saved} onLoaded={map=>{setSaved(map);setEditing(true);}}/>;
}
createRoot(document.getElementById('root')!).render(<BrowserRouter><Preview/></BrowserRouter>);
